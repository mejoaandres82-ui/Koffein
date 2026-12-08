<?php
/**
 * Staff-operated, server-side bridge from Koffein WordPress to FloCafe supply postings.
 *
 * It is deliberately not a WooCommerce stock synchronizer. A staff member must
 * identify a FloCafe supply and explicitly submit an accepted receipt or return.
 */
if (!defined('ABSPATH')) {
    exit;
}

if (!class_exists('KCX_FloCafe_Bridge')) {
    final class KCX_FloCafe_Bridge {
        const OPTION = 'kcx_flocafe_bridge_settings';
        const DB_VERSION_OPTION = 'kcx_flocafe_bridge_db_version';
        const DB_VERSION = '1';
        const PAGE_SLUG = 'kcx-flocafe-bridge';
        const CRON_HOOK = 'kcx_flocafe_dispatch_posting';
        const CAPABILITY = 'manage_woocommerce';

        public static function init() {
            add_action('plugins_loaded', array(__CLASS__, 'maybe_install_table'), 20);
            add_action('admin_menu', array(__CLASS__, 'register_admin_menu'), 99);
            add_action('admin_post_kcx_flocafe_save_settings', array(__CLASS__, 'save_settings'));
            add_action('admin_post_kcx_flocafe_post_movement', array(__CLASS__, 'post_movement'));
            add_action('admin_post_kcx_flocafe_retry_posting', array(__CLASS__, 'retry_posting'));
            add_action('admin_post_kcx_flocafe_process_pending', array(__CLASS__, 'process_pending'));
            add_action(self::CRON_HOOK, array(__CLASS__, 'dispatch_posting'), 10, 1);
        }

        private static function table_name() {
            global $wpdb;
            return $wpdb->prefix . 'kcx_flocafe_postings';
        }

        public static function maybe_install_table() {
            if (get_option(self::DB_VERSION_OPTION) === self::DB_VERSION) {
                return;
            }

            global $wpdb;
            require_once ABSPATH . 'wp-admin/includes/upgrade.php';

            $table = self::table_name();
            $charset_collate = $wpdb->get_charset_collate();
            $sql = "CREATE TABLE {$table} (
                id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
                idempotency_key char(64) NOT NULL,
                source_reference varchar(191) NOT NULL,
                supply_id varchar(191) NOT NULL,
                movement_type varchar(32) NOT NULL,
                quantity decimal(20,6) NOT NULL,
                unit varchar(32) NOT NULL,
                currency char(3) NOT NULL,
                amount_minor bigint(20) unsigned NOT NULL DEFAULT 0,
                request_json longtext NOT NULL,
                status varchar(24) NOT NULL DEFAULT 'queued',
                attempts int(10) unsigned NOT NULL DEFAULT 0,
                next_attempt_at datetime NOT NULL,
                locked_at datetime DEFAULT NULL,
                http_status smallint(5) unsigned DEFAULT NULL,
                response_json longtext DEFAULT NULL,
                last_error text DEFAULT NULL,
                created_at datetime NOT NULL,
                updated_at datetime NOT NULL,
                PRIMARY KEY  (id),
                UNIQUE KEY idempotency_key (idempotency_key),
                KEY status_next (status,next_attempt_at),
                KEY supply_created (supply_id,created_at)
            ) {$charset_collate};";

            dbDelta($sql);
            update_option(self::DB_VERSION_OPTION, self::DB_VERSION, false);
        }

        public static function register_admin_menu() {
            add_submenu_page(
                'woocommerce',
                'FloCafe Supply Bridge',
                'FloCafe Bridge',
                self::CAPABILITY,
                self::PAGE_SLUG,
                array(__CLASS__, 'render_admin_page')
            );
        }

        private static function settings() {
            $settings = get_option(self::OPTION, array());
            return is_array($settings) ? $settings : array();
        }

        private static function clean_base_url($value) {
            $url = untrailingslashit(esc_url_raw(trim((string) $value)));
            if ($url === '') {
                return '';
            }

            $parts = wp_parse_url($url);
            if (
                !is_array($parts) ||
                empty($parts['scheme']) ||
                strtolower($parts['scheme']) !== 'https' ||
                empty($parts['host']) ||
                !empty($parts['user']) ||
                !empty($parts['pass']) ||
                !empty($parts['query']) ||
                !empty($parts['fragment']) ||
                (!empty($parts['path']) && $parts['path'] !== '/')
            ) {
                return false;
            }

            return $url;
        }

        /**
         * Encrypt the API key with a key derived from WordPress auth salts.
         * A salt rotation intentionally invalidates the saved credential.
         */
        private static function encrypt_api_key($plain_text) {
            if (!function_exists('openssl_encrypt') || !function_exists('openssl_decrypt')) {
                return false;
            }

            $salt = wp_salt('auth');
            if (!is_string($salt) || strlen($salt) < 16) {
                return false;
            }

            try {
                $iv = random_bytes(12);
            } catch (Exception $error) {
                return false;
            }

            $tag = '';
            $cipher_text = openssl_encrypt(
                (string) $plain_text,
                'aes-256-gcm',
                hash('sha256', $salt, true),
                OPENSSL_RAW_DATA,
                $iv,
                $tag,
                site_url(),
                16
            );
            if ($cipher_text === false || strlen($tag) !== 16) {
                return false;
            }

            return 'v1:' . base64_encode($iv . $tag . $cipher_text);
        }

        private static function decrypt_api_key($encrypted) {
            if (
                !is_string($encrypted) ||
                strpos($encrypted, 'v1:') !== 0 ||
                !function_exists('openssl_decrypt')
            ) {
                return '';
            }

            $salt = wp_salt('auth');
            $packed = base64_decode(substr($encrypted, 3), true);
            if (!is_string($salt) || strlen($salt) < 16 || $packed === false || strlen($packed) <= 28) {
                return '';
            }

            $iv = substr($packed, 0, 12);
            $tag = substr($packed, 12, 16);
            $cipher_text = substr($packed, 28);
            $plain_text = openssl_decrypt(
                $cipher_text,
                'aes-256-gcm',
                hash('sha256', $salt, true),
                OPENSSL_RAW_DATA,
                $iv,
                $tag,
                site_url()
            );

            return is_string($plain_text) ? $plain_text : '';
        }

        private static function require_capability() {
            if (!current_user_can(self::CAPABILITY)) {
                wp_die(esc_html__('No tienes permiso para administrar la integración con FloCafe.', 'koffein-coffee-experience'), 403);
            }
        }

        private static function redirect($notice) {
            $url = add_query_arg(
                array(
                    'page' => self::PAGE_SLUG,
                    'kcx_bridge_notice' => sanitize_key($notice),
                ),
                admin_url('admin.php')
            );
            wp_safe_redirect($url);
            exit;
        }

        public static function save_settings() {
            self::require_capability();
            check_admin_referer('kcx_flocafe_save_settings');

            $old = self::settings();
            $base_raw = isset($_POST['base_url']) ? wp_unslash($_POST['base_url']) : '';
            $base_url = self::clean_base_url($base_raw);
            if ($base_url === false) {
                self::redirect('invalid_url');
            }

            $encrypted_key = isset($old['api_key_encrypted']) ? (string) $old['api_key_encrypted'] : '';
            if (!empty($_POST['clear_api_key'])) {
                $encrypted_key = '';
            } elseif (isset($_POST['api_key'])) {
                $candidate = trim(sanitize_text_field(wp_unslash($_POST['api_key'])));
                if ($candidate !== '') {
                    if (strlen($candidate) > 512 || preg_match('/\s/', $candidate)) {
                        self::redirect('invalid_key');
                    }
                    $encrypted_key = self::encrypt_api_key($candidate);
                    if ($encrypted_key === false) {
                        self::redirect('crypto_unavailable');
                    }
                }
            }

            $api_key = self::decrypt_api_key($encrypted_key);
            $enabled = !empty($_POST['enabled']);
            if ($enabled && ($base_url === '' || $api_key === '')) {
                self::redirect('missing_credentials');
            }

            update_option(
                self::OPTION,
                array(
                    'enabled' => $enabled,
                    'base_url' => $base_url,
                    'api_key_encrypted' => $encrypted_key,
                ),
                false
            );
            if ($enabled) {
                self::schedule_pending_postings();
            }

            self::redirect('settings_saved');
        }

        private static function validate_movement_input() {
            $supply_id = isset($_POST['supply_id'])
                ? trim(sanitize_text_field(wp_unslash($_POST['supply_id'])))
                : '';
            if ($supply_id === '' || strlen($supply_id) > 191 || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/', $supply_id)) {
                return new WP_Error('invalid_supply_id', 'El ID de insumo de FloCafe no es válido.');
            }

            $source_reference = isset($_POST['source_reference'])
                ? strtoupper(trim(sanitize_text_field(wp_unslash($_POST['source_reference']))))
                : '';
            if (
                $source_reference === '' ||
                strlen($source_reference) > 191 ||
                !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:\/# -]{0,190}$/', $source_reference)
            ) {
                return new WP_Error('invalid_source_reference', 'Indica una referencia única de recepción, factura o devolución.');
            }

            $movement = isset($_POST['movement'])
                ? sanitize_key(wp_unslash($_POST['movement']))
                : '';
            if (!in_array($movement, array('receive', 'supplier_return'), true)) {
                return new WP_Error('invalid_movement', 'Selecciona recepción o devolución a proveedor.');
            }

            $quantity_raw = isset($_POST['quantity']) ? trim((string) wp_unslash($_POST['quantity'])) : '';
            if ($quantity_raw === '' || !is_numeric($quantity_raw)) {
                return new WP_Error('invalid_quantity', 'La cantidad debe ser numérica y mayor que cero.');
            }
            $quantity = round(abs((float) $quantity_raw), 6);
            if (!is_finite($quantity) || $quantity <= 0 || $quantity > 1000000000000) {
                return new WP_Error('invalid_quantity', 'La cantidad debe ser mayor que cero y tener hasta seis decimales.');
            }

            $unit = isset($_POST['unit']) ? trim(sanitize_text_field(wp_unslash($_POST['unit']))) : '';
            if ($unit === '' || strlen($unit) > 16 || !preg_match('/^[A-Za-z][A-Za-z0-9 _\/-]{0,15}$/', $unit)) {
                return new WP_Error('invalid_unit', 'Indica la unidad base exacta registrada en FloCafe.');
            }

            $currency = isset($_POST['currency'])
                ? strtoupper(trim(sanitize_text_field(wp_unslash($_POST['currency']))))
                : '';
            if (!preg_match('/^[A-Z]{3}$/', $currency)) {
                return new WP_Error('invalid_currency', 'La moneda debe ser un código ISO de tres letras.');
            }

            $amount_raw = isset($_POST['amount_minor']) ? trim((string) wp_unslash($_POST['amount_minor'])) : '';
            if (!preg_match('/^(0|[1-9][0-9]{0,14})$/', $amount_raw)) {
                return new WP_Error('invalid_amount', 'El importe debe expresarse como entero en unidades menores de la moneda.');
            }

            $amount_minor = (int) $amount_raw;
            if ($movement === 'receive') {
                $body = array(
                    'movement_type' => 'receive',
                    'quantity' => $quantity,
                    'unit' => strtolower($unit),
                    'currency' => $currency,
                    'total_cost_minor' => $amount_minor,
                );
            } else {
                $body = array(
                    'movement_type' => 'adjustment',
                    'quantity' => -$quantity,
                    'unit' => $unit,
                    'currency' => $currency,
                    'credit_total_minor' => $amount_minor,
                );
            }

            return array(
                'supply_id' => $supply_id,
                'source_reference' => $source_reference,
                'movement' => $movement,
                'quantity' => $quantity,
                'unit' => $unit,
                'currency' => $currency,
                'amount_minor' => $amount_minor,
                'body' => $body,
            );
        }

        private static function idempotency_key($validated) {
            $identity = strtolower(site_url()) . '|' .
                $validated['supply_id'] . '|' .
                $validated['movement'] . '|' .
                $validated['source_reference'];

            // Stable across operator double-submits and retries, without exposing
            // invoice or delivery-note identifiers in the HTTP header.
            return hash('sha256', $identity);
        }

        private static function queue_posting($validated) {
            global $wpdb;
            $table = self::table_name();
            $now = current_time('mysql', true);
            $key = self::idempotency_key($validated);
            $request_json = wp_json_encode($validated['body']);

            if (!is_string($request_json)) {
                return new WP_Error('encode_failed', 'No se pudo preparar la solicitud de forma segura.');
            }

            $inserted = $wpdb->insert(
                $table,
                array(
                    'idempotency_key' => $key,
                    'source_reference' => $validated['source_reference'],
                    'supply_id' => $validated['supply_id'],
                    'movement_type' => $validated['movement'],
                    'quantity' => $validated['movement'] === 'supplier_return'
                        ? -$validated['quantity']
                        : $validated['quantity'],
                    'unit' => $validated['unit'],
                    'currency' => $validated['currency'],
                    'amount_minor' => $validated['amount_minor'],
                    'request_json' => $request_json,
                    'status' => 'queued',
                    'attempts' => 0,
                    'next_attempt_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ),
                array('%s', '%s', '%s', '%s', '%f', '%s', '%s', '%d', '%s', '%s', '%d', '%s', '%s', '%s')
            );

            if ($inserted !== 1) {
                $existing = $wpdb->get_row(
                    $wpdb->prepare(
                        "SELECT id, status FROM {$table} WHERE idempotency_key = %s",
                        $key
                    )
                );
                if ($existing) {
                    return new WP_Error(
                        'duplicate_source_reference',
                        'Esta referencia ya existe en la outbox (estado: ' . sanitize_key($existing->status) . '). No se creó un segundo movimiento.'
                    );
                }
                return new WP_Error('outbox_write_failed', 'No se pudo guardar la operación en la outbox local.');
            }

            return array('id' => (int) $wpdb->insert_id);
        }

        public static function post_movement() {
            self::require_capability();
            check_admin_referer('kcx_flocafe_post_movement');

            $settings = self::settings();
            $api_key = self::decrypt_api_key(isset($settings['api_key_encrypted']) ? $settings['api_key_encrypted'] : '');
            if (empty($settings['enabled']) || empty($settings['base_url']) || $api_key === '') {
                self::redirect('bridge_disabled');
            }

            $validated = self::validate_movement_input();
            if (is_wp_error($validated)) {
                self::redirect($validated->get_error_code());
            }

            $queued = self::queue_posting($validated);
            if (is_wp_error($queued)) {
                self::redirect($queued->get_error_code());
            }

            // Persist first and hand delivery to WP-Cron. The admin page also
            // exposes a manual processor when site cron is disabled.
            self::schedule_posting($queued['id'], 1);
            self::redirect('posting_queued');
        }

        private static function schedule_posting($posting_id, $delay_seconds) {
            $posting_id = (int) $posting_id;
            $args = array($posting_id);
            if (!wp_next_scheduled(self::CRON_HOOK, $args)) {
                wp_schedule_single_event(time() + max(1, (int) $delay_seconds), self::CRON_HOOK, $args);
            }
        }

        private static function retry_delay($attempts) {
            $power = min(8, max(0, (int) $attempts - 1));
            return min(21600, 60 * (2 ** $power));
        }

        private static function update_posting($posting_id, $data) {
            global $wpdb;
            $data['updated_at'] = current_time('mysql', true);
            return $wpdb->update(self::table_name(), $data, array('id' => (int) $posting_id));
        }

        public static function dispatch_posting($posting_id) {
            global $wpdb;

            $posting_id = (int) $posting_id;
            if ($posting_id <= 0) {
                return false;
            }

            $settings = self::settings();
            $api_key = self::decrypt_api_key(isset($settings['api_key_encrypted']) ? $settings['api_key_encrypted'] : '');
            if (empty($settings['enabled']) || empty($settings['base_url']) || $api_key === '') {
                return false;
            }

            $table = self::table_name();
            $now = current_time('mysql', true);
            $stale_lock = gmdate('Y-m-d H:i:s', time() - 180);
            $claimed = $wpdb->query(
                $wpdb->prepare(
                    "UPDATE {$table}
                    SET status = 'sending', attempts = attempts + 1, locked_at = %s, updated_at = %s
                    WHERE id = %d AND (
                        (status IN ('queued', 'retry') AND next_attempt_at <= %s)
                        OR (status = 'sending' AND locked_at IS NOT NULL AND locked_at < %s)
                    )",
                    $now,
                    $now,
                    $posting_id,
                    $now,
                    $stale_lock
                )
            );

            if ((int) $claimed !== 1) {
                return false;
            }

            $posting = $wpdb->get_row(
                $wpdb->prepare("SELECT * FROM {$table} WHERE id = %d", $posting_id)
            );
            if (!$posting) {
                return false;
            }

            $body = json_decode($posting->request_json, true);
            if (!is_array($body)) {
                self::update_posting(
                    $posting_id,
                    array(
                        'status' => 'needs_review',
                        'locked_at' => null,
                        'last_error' => 'El payload guardado no es JSON válido; no se envió.',
                    )
                );
                return false;
            }

            $base_url = self::clean_base_url($settings['base_url']);
            if ($base_url === false || $base_url === '') {
                self::update_posting(
                    $posting_id,
                    array(
                        'status' => 'needs_review',
                        'locked_at' => null,
                        'last_error' => 'La URL configurada ya no es válida; no se envió.',
                    )
                );
                return false;
            }

            $url = $base_url . '/api/integrations/v1/supplies/' . rawurlencode($posting->supply_id) . '/movements';
            $response = wp_remote_post(
                $url,
                array(
                    'timeout' => 20,
                    'redirection' => 0,
                    'blocking' => true,
                    'sslverify' => true,
                    'headers' => array(
                        'Authorization' => 'Bearer ' . $api_key,
                        'Content-Type' => 'application/json',
                        'Accept' => 'application/json',
                        'Idempotency-Key' => $posting->idempotency_key,
                    ),
                    'body' => $posting->request_json,
                )
            );

            $attempts = (int) $posting->attempts;
            if (is_wp_error($response)) {
                $error_code = sanitize_key($response->get_error_code());
                $delay = self::retry_delay($attempts);
                self::update_posting(
                    $posting_id,
                    array(
                        'status' => 'retry',
                        'locked_at' => null,
                        'next_attempt_at' => gmdate('Y-m-d H:i:s', time() + $delay),
                        'last_error' => 'Error de transporte (' . ($error_code !== '' ? $error_code : 'http_error') . ').',
                    )
                );
                self::schedule_posting($posting_id, $delay);
                return false;
            }

            $http_status = (int) wp_remote_retrieve_response_code($response);
            $response_body = (string) wp_remote_retrieve_body($response);
            $decoded_response = json_decode($response_body, true);
            $stored_response = wp_json_encode(
                is_array($decoded_response)
                    ? $decoded_response
                    : array('body_excerpt' => substr($response_body, 0, 1000))
            );

            if ($http_status >= 200 && $http_status < 300) {
                self::update_posting(
                    $posting_id,
                    array(
                        'status' => 'acknowledged',
                        'locked_at' => null,
                        'http_status' => $http_status,
                        'response_json' => $stored_response,
                        'last_error' => null,
                    )
                );
                return true;
            }

            if ($http_status === 429 || $http_status >= 500) {
                $delay = self::retry_delay($attempts);
                self::update_posting(
                    $posting_id,
                    array(
                        'status' => 'retry',
                        'locked_at' => null,
                        'http_status' => $http_status,
                        'response_json' => $stored_response,
                        'next_attempt_at' => gmdate('Y-m-d H:i:s', time() + $delay),
                        'last_error' => 'FloCafe respondió HTTP ' . $http_status . '; se reintentará con la misma clave.',
                    )
                );
                self::schedule_posting($posting_id, $delay);
                return false;
            }

            self::update_posting(
                $posting_id,
                array(
                    'status' => 'needs_review',
                    'locked_at' => null,
                    'http_status' => $http_status,
                    'response_json' => $stored_response,
                    'last_error' => 'FloCafe respondió HTTP ' . $http_status . '; no habrá reintento automático.',
                )
            );
            return false;
        }

        public static function retry_posting() {
            self::require_capability();
            $posting_id = isset($_GET['posting_id']) ? absint($_GET['posting_id']) : 0;
            check_admin_referer('kcx_flocafe_retry_' . $posting_id);

            global $wpdb;
            if ($posting_id > 0) {
                $now = current_time('mysql', true);
                $wpdb->query(
                    $wpdb->prepare(
                        "UPDATE " . self::table_name() . "
                        SET status = 'retry', next_attempt_at = %s, locked_at = NULL, last_error = NULL, updated_at = %s
                        WHERE id = %d AND status = 'retry'",
                        $now,
                        $now,
                        $posting_id
                    )
                );
                self::schedule_posting($posting_id, 1);
            }

            self::redirect('retry_requested');
        }

        private static function schedule_pending_postings() {
            global $wpdb;
            $table = self::table_name();
            $now = current_time('mysql', true);
            $ids = $wpdb->get_col(
                $wpdb->prepare(
                    "SELECT id FROM {$table}
                    WHERE status IN ('queued', 'retry') AND next_attempt_at <= %s
                    ORDER BY id ASC LIMIT 50",
                    $now
                )
            );
            foreach ($ids as $id) {
                self::schedule_posting((int) $id, 1);
            }
        }

        public static function process_pending() {
            self::require_capability();
            check_admin_referer('kcx_flocafe_process_pending');

            global $wpdb;
            $table = self::table_name();
            $now = current_time('mysql', true);
            $ids = $wpdb->get_col(
                $wpdb->prepare(
                    "SELECT id FROM {$table}
                    WHERE status IN ('queued', 'retry') AND next_attempt_at <= %s
                    ORDER BY id ASC LIMIT 10",
                    $now
                )
            );

            foreach ($ids as $id) {
                self::dispatch_posting((int) $id);
            }

            self::redirect('pending_processed');
        }

        private static function notice_text($notice) {
            $messages = array(
                'settings_saved' => 'Configuración guardada. La API key se almacena cifrada y permanece solo en el servidor.',
                'invalid_url' => 'La URL debe ser un origen HTTPS válido, sin ruta, parámetros ni credenciales.',
                'invalid_key' => 'La API key contiene caracteres no válidos o supera el límite permitido.',
                'crypto_unavailable' => 'No se pudo cifrar la API key. Verifica que OpenSSL esté disponible y vuelve a introducirla.',
                'missing_credentials' => 'Para habilitar el puente necesitas URL HTTPS y una API key válida.',
                'invalid_supply_id' => 'El ID de insumo enviado no es válido.',
                'invalid_source_reference' => 'Indica una referencia única de recepción, factura o devolución.',
                'invalid_movement' => 'Selecciona una recepción o devolución válida.',
                'invalid_quantity' => 'La cantidad debe ser mayor que cero y tener hasta seis decimales.',
                'invalid_unit' => 'La unidad base no es válida (máximo 16 caracteres).',
                'invalid_currency' => 'La moneda debe ser un código ISO de tres letras.',
                'invalid_amount' => 'El importe debe ser un entero en unidades menores de la moneda.',
                'encode_failed' => 'No se pudo serializar la operación.',
                'outbox_write_failed' => 'No se pudo guardar la operación en la outbox.',
                'duplicate_source_reference' => 'Esa referencia ya se registró localmente. Revisa el historial; no se creó otro movimiento.',
                'bridge_disabled' => 'El puente está deshabilitado o la API key no se pudo descifrar; no se envió ningún movimiento.',
                'posting_queued' => 'La operación quedó registrada en la outbox. Consulta su estado antes de repetirla.',
                'retry_requested' => 'Se solicitó un reintento con el mismo payload y la misma clave idempotente.',
                'pending_processed' => 'Se procesaron hasta diez operaciones pendientes elegibles.',
            );
            return isset($messages[$notice]) ? $messages[$notice] : '';
        }

        public static function render_admin_page() {
            self::require_capability();
            global $wpdb;

            $settings = self::settings();
            $enabled = !empty($settings['enabled']);
            $base_url = isset($settings['base_url']) ? (string) $settings['base_url'] : '';
            $key_saved = self::decrypt_api_key(isset($settings['api_key_encrypted']) ? $settings['api_key_encrypted'] : '') !== '';
            $notice = isset($_GET['kcx_bridge_notice'])
                ? self::notice_text(sanitize_key(wp_unslash($_GET['kcx_bridge_notice'])))
                : '';

            $rows = $wpdb->get_results(
                "SELECT id, idempotency_key, source_reference, supply_id, movement_type, quantity, unit, currency,
                    amount_minor, status, attempts, http_status, last_error, created_at
                FROM " . self::table_name() . "
                ORDER BY id DESC LIMIT 20"
            );

            echo '<div class="wrap">';
            echo '<h1>FloCafe Supply Bridge</h1>';
            echo '<p>Puente manual y server-side para registrar recepciones y devoluciones de insumos en FloCafe.</p>';

            if ($notice !== '') {
                echo '<div class="notice notice-info is-dismissible"><p>' . esc_html($notice) . '</p></div>';
            }

            echo '<h2>Conexión</h2>';
            echo '<p><strong>Estado:</strong> ' . ($enabled ? '<span style="color:#16803c">Habilitado</span>' : '<span>Deshabilitado</span>') . ' · API key: ' . ($key_saved ? 'cifrada en servidor' : 'no configurada') . '</p>';
            echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
            echo '<input type="hidden" name="action" value="kcx_flocafe_save_settings">';
            wp_nonce_field('kcx_flocafe_save_settings');
            echo '<table class="form-table" role="presentation"><tbody>';
            echo '<tr><th scope="row"><label for="kcx-flocafe-base-url">URL base de FloCafe</label></th><td><input id="kcx-flocafe-base-url" name="base_url" type="url" class="regular-text" value="' . esc_attr($base_url) . '" placeholder="https://flocafe-staging.example" autocomplete="url"><p class="description">Solo HTTPS. Introduce el origen del servidor, no la ruta de la API.</p></td></tr>';
            echo '<tr><th scope="row"><label for="kcx-flocafe-api-key">API key</label></th><td><input id="kcx-flocafe-api-key" name="api_key" type="password" class="regular-text" value="" autocomplete="new-password" placeholder="' . ($key_saved ? 'Dejar vacío para conservar la key guardada' : 'Pega la key con scope supplies:write') . '"><p class="description">Se cifra con los salts de autenticación de WordPress. Nunca se envía al navegador ni se muestra después de guardarla.</p><label><input type="checkbox" name="clear_api_key" value="1"> Eliminar la key guardada</label></td></tr>';
            echo '<tr><th scope="row">Activación</th><td><label><input type="checkbox" name="enabled" value="1" ' . checked($enabled, true, false) . '> Permitir envíos manuales a FloCafe</label><p class="description">Deshabilitado por defecto. Actívalo solo después de validar una conexión HTTPS de staging y los IDs/unidades de insumos.</p></td></tr>';
            echo '</tbody></table>';
            submit_button('Guardar conexión');
            echo '</form>';

            echo '<hr><h2>Registrar recepción o devolución</h2>';
            echo '<p>Usa el ID estable del insumo de FloCafe, su unidad base exacta y una referencia única de documento/recepción. La referencia evita duplicar el mismo evento por doble clic o reenvío del operador.</p>';
            echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '">';
            echo '<input type="hidden" name="action" value="kcx_flocafe_post_movement">';
            wp_nonce_field('kcx_flocafe_post_movement');
            echo '<table class="form-table" role="presentation"><tbody>';
            echo '<tr><th scope="row"><label for="kcx-supply-id">ID de insumo FloCafe</label></th><td><input id="kcx-supply-id" name="supply_id" type="text" class="regular-text" required maxlength="191" autocomplete="off"></td></tr>';
            echo '<tr><th scope="row"><label for="kcx-source-reference">Referencia de documento</label></th><td><input id="kcx-source-reference" name="source_reference" type="text" class="regular-text" required maxlength="191" placeholder="REM-2026-001 / factura / folio"><p class="description">Usa una referencia diferente por cada recepción parcial o devolución. La misma referencia + insumo + tipo genera la misma Idempotency-Key.</p></td></tr>';
            echo '<tr><th scope="row"><label for="kcx-movement">Operación</label></th><td><select id="kcx-movement" name="movement" required><option value="receive">Recepción de proveedor (+ stock)</option><option value="supplier_return">Devolución a proveedor (- stock)</option></select></td></tr>';
            echo '<tr><th scope="row"><label for="kcx-quantity">Cantidad</label></th><td><input id="kcx-quantity" name="quantity" type="number" min="0.000001" max="1000000000000" step="0.000001" required></td></tr>';
            echo '<tr><th scope="row"><label for="kcx-unit">Unidad base</label></th><td><input id="kcx-unit" name="unit" type="text" class="small-text" maxlength="32" placeholder="g, ml, kg…" required></td></tr>';
            $default_currency = function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : 'MXN';
            echo '<tr><th scope="row"><label for="kcx-currency">Moneda</label></th><td><input id="kcx-currency" name="currency" type="text" class="small-text" value="' . esc_attr($default_currency) . '" maxlength="3" required></td></tr>';
            echo '<tr><th scope="row"><label for="kcx-amount-minor">Importe en unidades menores</label></th><td><input id="kcx-amount-minor" name="amount_minor" type="number" min="0" step="1" value="0" required><p class="description">Ejemplo: 12500 representa $125.00 MXN. En devoluciones se registra como crédito de auditoría; FloCafe no crea aquí una cuenta por pagar.</p></td></tr>';
            echo '</tbody></table>';
            submit_button('Guardar y enviar movimiento', 'primary', 'submit', false, $enabled && $key_saved ? array() : array('disabled' => 'disabled'));
            if (!$enabled || !$key_saved) {
                echo '<p class="description">El formulario se activa después de configurar y habilitar la conexión.</p>';
            }
            echo '</form>';

            echo '<hr><h2>Outbox y entregas</h2>';
            echo '<p>La operación se guarda antes del envío. Los reintentos conservan exactamente el payload y la clave idempotente originales.</p>';
            $process_url = wp_nonce_url(
                add_query_arg(
                    array('action' => 'kcx_flocafe_process_pending'),
                    admin_url('admin-post.php')
                ),
                'kcx_flocafe_process_pending'
            );
            echo '<p><a class="button" href="' . esc_url($process_url) . '">Procesar pendientes elegibles</a></p>';
            echo '<table class="widefat striped"><thead><tr><th>Fecha UTC</th><th>Insumo</th><th>Referencia</th><th>Operación</th><th>Cantidad</th><th>Importe menor</th><th>Idempotency key</th><th>Estado</th><th>Intentos / HTTP</th><th>Acción</th></tr></thead><tbody>';

            if (empty($rows)) {
                echo '<tr><td colspan="10">Todavía no hay movimientos enviados desde este puente.</td></tr>';
            } else {
                $status_labels = array(
                    'queued' => 'En cola',
                    'sending' => 'Enviando',
                    'retry' => 'Reintento programado',
                    'acknowledged' => 'Confirmado por FloCafe',
                    'needs_review' => 'Revisión requerida',
                );
                foreach ($rows as $row) {
                    $label = isset($status_labels[$row->status]) ? $status_labels[$row->status] : $row->status;
                    echo '<tr>';
                    echo '<td>' . esc_html($row->created_at) . '</td>';
                    echo '<td><code>' . esc_html($row->supply_id) . '</code></td>';
                    echo '<td>' . esc_html($row->source_reference) . '</td>';
                    echo '<td>' . esc_html($row->movement_type === 'supplier_return' ? 'Devolución' : 'Recepción') . '</td>';
                    echo '<td>' . esc_html(rtrim(rtrim(number_format((float) $row->quantity, 6, '.', ''), '0'), '.')) . ' ' . esc_html($row->unit) . '</td>';
                    echo '<td>' . esc_html($row->amount_minor . ' ' . $row->currency) . '</td>';
                    echo '<td><code>' . esc_html(substr($row->idempotency_key, 0, 8)) . '…</code></td>';
                    echo '<td>' . esc_html($label) . ($row->last_error ? '<br><small>' . esc_html($row->last_error) . '</small>' : '') . '</td>';
                    echo '<td>' . esc_html((string) $row->attempts) . ' / ' . esc_html($row->http_status ? (string) $row->http_status : '—') . '</td>';
                    echo '<td>';
                    if ($row->status === 'retry') {
                        $retry_url = wp_nonce_url(
                            add_query_arg(
                                array(
                                    'action' => 'kcx_flocafe_retry_posting',
                                    'posting_id' => (int) $row->id,
                                ),
                                admin_url('admin-post.php')
                            ),
                            'kcx_flocafe_retry_' . (int) $row->id
                        );
                        echo '<a class="button button-small" href="' . esc_url($retry_url) . '">Reintentar</a>';
                    } elseif ($row->status === 'needs_review') {
                        echo '<span aria-label="No se reintentará automáticamente">Revisar manualmente</span>';
                    } else {
                        echo '—';
                    }
                    echo '</td></tr>';
                }
            }

            echo '</tbody></table>';
            echo '<p class="description">Un HTTP 409 u otro 4xx no se reintenta automáticamente. Revisa el motivo y concilia el stock antes de crear una nueva referencia.</p>';
            echo '</div>';
        }
    }
}
