<?php
/**
 * Plugin Name: Koffein Coffee Experience
 * Description: Coffee discovery and WooCommerce storefront experience for Koffein.
 * Version: 0.1.1
 * Author: Koffein Digital Experience
 * Text Domain: koffein-coffee-experience
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!class_exists('Koffein_Coffee_Experience')) {
    final class Koffein_Coffee_Experience {
        const VERSION = '0.1.1';
        const HANDLE = 'koffein-coffee-experience';

        public static function init() {
            add_action('wp_enqueue_scripts', array(__CLASS__, 'register_assets'));
            add_shortcode('koffein_experience', array(__CLASS__, 'render_shortcode'));
        }

        public static function register_assets() {
            $base_url = plugin_dir_url(__FILE__);

            wp_register_style(
                self::HANDLE,
                $base_url . 'assets/koffein-experience.css',
                array(),
                self::VERSION
            );

            wp_register_script(
                self::HANDLE,
                $base_url . 'assets/koffein-experience.js',
                array(),
                self::VERSION,
                true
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
                ),
                $atts,
                'koffein_experience'
            );

            wp_enqueue_style(self::HANDLE);
            wp_enqueue_script(self::HANDLE);

            $config = array(
                'apiRoot' => esc_url_raw(rest_url('wc/store/v1/')),
                'shopUrl' => esc_url_raw(wc_get_page_permalink('shop')),
                'cartUrl' => esc_url_raw(wc_get_cart_url()),
                'checkoutUrl' => esc_url_raw(wc_get_checkout_url()),
                'contactUrl' => esc_url_raw(home_url('/contacto-visitanos/')),
                'logoUrl' => esc_url_raw('https://koffein.mx/wp-content/uploads/2026/09/Koffein-logo-trans.png'),
                'nonce' => wp_create_nonce('wc_store_api'),
                'currency' => get_woocommerce_currency(),
                'showFinder' => strtolower((string) $atts['show_finder']) !== 'no',
                'showRoastery' => strtolower((string) $atts['show_roastery']) !== 'no',
            );

            wp_localize_script(self::HANDLE, 'KOFFEIN_EXPERIENCE', $config);

            return
                '<div class="kcx-root" data-kcx-root>' .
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
