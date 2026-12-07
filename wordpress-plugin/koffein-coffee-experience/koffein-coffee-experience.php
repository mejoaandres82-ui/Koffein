<?php
/**
 * Plugin Name: Koffein Coffee Experience
 * Description: Coffee discovery and WooCommerce storefront experience for Koffein.
 * Version: 0.3.5
 * Author: Koffein Digital Experience
 * Text Domain: koffein-coffee-experience
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!class_exists('Koffein_Coffee_Experience')) {
    final class Koffein_Coffee_Experience {
        const VERSION = '0.3.5';
        const HANDLE = 'koffein-coffee-experience';
        const MOTION_HANDLE = 'koffein-experience-motion';
        const ANALYTICS_HANDLE = 'koffein-experience-analytics';
        const MODEL_HANDLE = 'koffein-experience-3d';
        const MENU_CONCEPT_HANDLE = 'koffein-menu-concepts';
        const SERVICEWARE_HANDLE = 'koffein-serviceware';
        const SHARED_VIEWER_HANDLE = 'kcx-shared-model-viewer';
        const MENU_3D_STYLE_HANDLE = 'kcx-menu-3d-style';
        const RECOMMENDATION_HANDLE = 'kcx-recommendation-engine';
        const RECOMMENDATION_STYLE_HANDLE = 'kcx-recommendations-style';
        const PAIRING_HANDLE = 'kcx-pairing-engine';
        const PAIRING_STYLE_HANDLE = 'kcx-pairings-style';
        const COFFEE_LAB_HANDLE = 'kcx-coffee-lab';
        const COFFEE_LAB_STYLE_HANDLE = 'kcx-coffee-lab-style';
        const FAVORITES_HANDLE = 'kcx-favorites';
        const FAVORITES_STYLE_HANDLE = 'kcx-favorites-style';
        const WINTER_OPTION = 'kcx_winter_rituals_2026_enabled';
        const WINTER_STYLE_HANDLE = 'kcx-winter-rituals-2026';
        const WINTER_SCRIPT_HANDLE = 'kcx-winter-rituals-2026';

        public static function init() {
            add_action('wp_enqueue_scripts', array(__CLASS__, 'register_assets'));
            add_shortcode('koffein_experience', array(__CLASS__, 'render_shortcode'));
            add_action('admin_menu', array(__CLASS__, 'register_admin_page'));
            add_action('admin_init', array(__CLASS__, 'register_settings'));
        }

        public static function register_admin_page() {
            add_options_page('Koffein Experience', 'Koffein Experience', 'manage_options', 'koffein-experience', array(__CLASS__, 'render_admin_page'));
        }

        public static function register_settings() {
            register_setting('kcx_experience_settings', self::WINTER_OPTION, array(
                'type' => 'string',
                'sanitize_callback' => array(__CLASS__, 'sanitize_winter_setting'),
                'default' => '0',
            ));
            add_settings_section('kcx_seasonal_section', 'Campañas de temporada', array(__CLASS__, 'render_settings_intro'), 'koffein-experience');
            add_settings_field(self::WINTER_OPTION, 'Winter Rituals 2026', array(__CLASS__, 'render_winter_setting'), 'koffein-experience', 'kcx_seasonal_section');
        }

        public static function sanitize_winter_setting($value) {
            return ($value === '1' || $value === 1) ? '1' : '0';
        }

        public static function render_settings_intro() {
            echo '<p>Activa detalles visuales estacionales sin cambiar el catálogo, precios, disponibilidad ni proceso de compra.</p>';
        }

        public static function render_winter_setting() {
            $enabled = get_option(self::WINTER_OPTION, '0') === '1';
            echo '<input type="hidden" name="' . esc_attr(self::WINTER_OPTION) . '" value="0" />';
            echo '<label><input type="checkbox" name="' . esc_attr(self::WINTER_OPTION) . '" value="1" ' . checked($enabled, true, false) . ' /> Activar detalles de campaña Winter Rituals 2026</label>';
            echo '<p class="description">Añade un distintivo editorial y una ambientación cálida a la portada de Koffein. Puedes desactivarla en cualquier momento.</p>';
        }

        public static function render_admin_page() {
            if (!current_user_can('manage_options')) {
                return;
            }
            echo '<div class="wrap"><h1>Koffein Experience</h1>';
            echo '<p>Configuración de detalles opcionales para la experiencia digital.</p>';
            echo '<form action="options.php" method="post">';
            settings_fields('kcx_experience_settings');
            do_settings_sections('koffein-experience');
            submit_button('Guardar cambios');
            echo '</form></div>';
        }

        public static function register_assets() {
            $base_url = plugin_dir_url(__FILE__);

            wp_register_script(
                self::FAVORITES_HANDLE,
                $base_url . 'assets/kcx-favorites.js',
                array(),
                self::VERSION,
                true
            );

            wp_register_style(
                self::FAVORITES_STYLE_HANDLE,
                $base_url . 'assets/kcx-favorites.css',
                array(self::HANDLE),
                self::VERSION
            );

            wp_register_style(
                self::HANDLE,
                $base_url . 'assets/koffein-experience.css',
                array(),
                self::VERSION
            );
            wp_register_style(self::WINTER_STYLE_HANDLE, $base_url . 'assets/seasonal/winter-2026/winter-rituals.css', array(self::HANDLE), self::VERSION);
            wp_register_script(self::WINTER_SCRIPT_HANDLE, $base_url . 'assets/seasonal/winter-2026/winter-rituals.js', array(self::HANDLE), self::VERSION, true);

            wp_register_script(
                self::HANDLE,
                $base_url . 'assets/koffein-experience.js',
                array(self::FAVORITES_HANDLE),
                self::VERSION,
                true
            );

            wp_register_script(
                self::PAIRING_HANDLE,
                $base_url . 'assets/kcx-pairing-engine.js',
                array(self::HANDLE),
                self::VERSION,
                true
            );

            wp_register_style(
                self::PAIRING_STYLE_HANDLE,
                $base_url . 'assets/kcx-pairings.css',
                array(self::HANDLE),
                self::VERSION
            );

            wp_register_script(
                self::COFFEE_LAB_HANDLE,
                $base_url . 'assets/kcx-coffee-lab.js',
                array(self::HANDLE),
                self::VERSION,
                true
            );

            wp_register_style(
                self::COFFEE_LAB_STYLE_HANDLE,
                $base_url . 'assets/kcx-coffee-lab.css',
                array(self::HANDLE),
                self::VERSION
            );

            wp_register_style(
                self::MOTION_HANDLE,
                $base_url . 'assets/kcx-motion.css',
                array(self::HANDLE),
                self::VERSION
            );

            wp_register_script(
                self::RECOMMENDATION_HANDLE,
                $base_url . 'assets/kcx-recommendation-engine.js',
                array(self::HANDLE),
                self::VERSION,
                true
            );

            wp_register_style(
                self::RECOMMENDATION_STYLE_HANDLE,
                $base_url . 'assets/kcx-recommendations.css',
                array(self::HANDLE),
                self::VERSION
            );

            wp_register_script(
                self::MOTION_HANDLE,
                $base_url . 'assets/kcx-motion.js',
                array(self::HANDLE),
                self::VERSION,
                true
            );

            wp_register_script(
                self::ANALYTICS_HANDLE,
                $base_url . 'assets/kcx-neuro-analytics.js',
                array(self::HANDLE),
                self::VERSION,
                true
            );

            wp_register_script(
                self::MODEL_HANDLE,
                $base_url . 'assets/kcx-product-3d.js',
                array(self::HANDLE),
                self::VERSION,
                true
            );

            wp_register_script(
                self::SHARED_VIEWER_HANDLE,
                $base_url . 'assets/kcx-shared-model-viewer.js',
                array(),
                self::VERSION,
                true
            );

            wp_register_script(
                self::MENU_CONCEPT_HANDLE,
                $base_url . 'assets/kcx-menu-concepts.js',
                array(self::HANDLE, self::SHARED_VIEWER_HANDLE),
                self::VERSION,
                true
            );

            wp_register_script(
                self::SERVICEWARE_HANDLE,
                $base_url . 'assets/kcx-serviceware.js',
                array(self::HANDLE, self::SHARED_VIEWER_HANDLE),
                self::VERSION,
                true
            );

            wp_register_style(
                self::MENU_3D_STYLE_HANDLE,
                $base_url . 'assets/kcx-menu-3d.css',
                array(self::HANDLE, self::MOTION_HANDLE),
                self::VERSION
            );
        }

        public static function render_shortcode($atts = array(), $content = null) {
            if (!class_exists('WooCommerce')) {
                return '<div class="kcx-notice" role="status">La experiencia de compra requiere WooCommerce activo.</div>';
            }

            $atts = shortcode_atts(
                array(
                    'show_finder' => 'yes',
                    'show_roastery' => 'yes',
                    'show_coffee_lab' => 'yes',
                ),
                $atts,
                'koffein_experience'
            );

            $base_url = plugin_dir_url(__FILE__);

            wp_enqueue_style(self::HANDLE);
            wp_enqueue_style(self::MOTION_HANDLE);
            wp_enqueue_style(self::MENU_3D_STYLE_HANDLE);
            wp_enqueue_style(self::RECOMMENDATION_STYLE_HANDLE);
            wp_enqueue_style(self::PAIRING_STYLE_HANDLE);
            wp_enqueue_style(self::COFFEE_LAB_STYLE_HANDLE);
            wp_enqueue_style(self::FAVORITES_STYLE_HANDLE);
            wp_enqueue_script(self::HANDLE);
            wp_enqueue_script(self::RECOMMENDATION_HANDLE);
            wp_enqueue_script(self::PAIRING_HANDLE);
            wp_enqueue_script(self::COFFEE_LAB_HANDLE);
            wp_enqueue_script(self::MOTION_HANDLE);
            wp_enqueue_script(self::ANALYTICS_HANDLE);
            wp_enqueue_script(self::SHARED_VIEWER_HANDLE);
            wp_enqueue_script(self::MENU_CONCEPT_HANDLE);
            wp_enqueue_script(self::SERVICEWARE_HANDLE);

            $winter_enabled = get_option(self::WINTER_OPTION, '0') === '1';
            if ($winter_enabled) {
                wp_enqueue_style(self::WINTER_STYLE_HANDLE);
                wp_enqueue_script(self::WINTER_SCRIPT_HANDLE);
            }

            $config = array(
                'apiRoot' => esc_url_raw(rest_url('wc/store/v1/')),
                'shopUrl' => esc_url_raw(wc_get_page_permalink('shop')),
                'cartUrl' => esc_url_raw(wc_get_cart_url()),
                'checkoutUrl' => esc_url_raw(wc_get_checkout_url()),
                'contactUrl' => esc_url_raw(home_url('/contacto-visitanos/')),
                'logoUrl' => esc_url_raw('https://koffein.mx/wp-content/uploads/2026/09/Koffein-logo-trans.png'),
                'modelManifestUrl' => esc_url_raw($base_url . 'assets/kcx-product-models.v1.json'),
                'modelAssetBaseUrl' => esc_url_raw($base_url . 'assets/models/'),
                'menuManifestUrl' => esc_url_raw($base_url . 'assets/koffein-digital-menu.v15.json'),
                'menuConceptManifestUrl' => esc_url_raw($base_url . 'assets/kcx-menu-concept-assets.v1.json'),
                'menuConceptAssetBaseUrl' => esc_url_raw($base_url . 'assets/menu-concepts/'),
                'pairingRulesUrl' => esc_url_raw($base_url . 'assets/kcx-pairing-rules.v1.json'),
                'coffeeLabManifestUrl' => esc_url_raw($base_url . 'assets/kcx-coffee-lab.v7.json'),
                'servicewareManifestUrl' => esc_url_raw($base_url . 'assets/kcx-serviceware-assets.v1.json'),
                'servicewareAssetBaseUrl' => esc_url_raw($base_url . 'assets/serviceware/'),
                'servicewareMapUrl' => esc_url_raw($base_url . 'assets/kcx-menu-serviceware-map.v1.json'),
                'viewerLibraryUrl' => esc_url_raw('https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js'),
                'nonce' => wp_create_nonce('wc_store_api'),
                'currency' => get_woocommerce_currency(),
                'showFinder' => strtolower((string) $atts['show_finder']) !== 'no',
                'showRoastery' => strtolower((string) $atts['show_roastery']) !== 'no',
                'showCoffeeLab' => strtolower((string) $atts['show_coffee_lab']) !== 'no',
            );

            wp_localize_script(self::HANDLE, 'KOFFEIN_EXPERIENCE', $config);

            $seasonal_attributes = $winter_enabled
                ? ' data-kcx-seasonal="winter-2026" data-kcx-winter-icon="' . esc_url($base_url . 'assets/seasonal/winter-2026/sparkles.svg') . '"'
                : '';

            return
                '<div class="kcx-root" data-kcx-root' . $seasonal_attributes . '>' .
                    '<div class="kcx-loading" role="status" aria-live="polite">' .
                        '<span class="kcx-loader" aria-hidden="true"></span>' .
                        '<span>Preparando la experiencia Koffein…</span>' .
                    '</div>' .
                    '<noscript>Activa JavaScript para explorar el catálogo interactivo. También puedes visitar la <a href="' . esc_url(wc_get_page_permalink('shop')) . '">tienda Koffein</a>.</noscript>' .
                '</div>';
        }
    }

    Koffein_Coffee_Experience::init();
}
