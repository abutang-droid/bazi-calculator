<?php
/**
 * Plugin Name: OraSage Payment
 * Description: OraSage 八字计算器支付对接 — postMessage 跨域支付 + 报告推送
 * Version: 1.0.0
 * Author: OraSage
 * Text Domain: orasage-payment
 */

// 防止直接访问
defined('ABSPATH') or die('No direct access');

// ── 调试：确认插件是否加载 ──
// 在 wp_footer 输出标记，打开页面底部查看是否有 "ORASAGE_LOADED"
add_action('wp_footer', function () { echo '<!-- ORASAGE_LOADED -->'; });

// ============================================================
// 配置：如果你的计算器 iframe id 不是 orasage-calculator，请修改此处
// ============================================================
define('ORASAGE_APP_IFRAME_ID', 'orasage-calculator');

// ============================================================
// 1. 在页面底部注入 Modal 弹窗 HTML + JS
// ============================================================
add_action('wp_footer', 'orasage_inject_payment_modal');

function orasage_inject_payment_modal() {
    ?>
    <div id="orasage-payment-modal"
         style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); z-index:999999;">
        <div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); background:#fff; padding:24px; width:90%; max-width:520px; border-radius:12px; box-shadow:0 8px 40px rgba(0,0,0,0.15);">

            <!-- 关闭按钮 -->
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
                <h3 style="margin:0; font-size:18px;">Complete Your Purchase</h3>
                <span id="orasage-close-modal"
                      style="cursor:pointer; font-size:22px; line-height:1; color:#888; padding:0 8px;">&times;</span>
            </div>

            <!-- 结算 iframe -->
            <iframe id="orasage-checkout-iframe"
                    src=""
                    style="width:100%; height:480px; border:none; border-radius:8px;"></iframe>
        </div>
    </div>

    <script>
    (function() {
        var APP_IFRAME_ID = '<?php echo esc_js(ORASAGE_APP_IFRAME_ID); ?>';
        var MODAL_ID       = 'orasage-payment-modal';
        var WP_DOMAIN      = '<?php echo esc_js(home_url()); ?>';

        window.addEventListener('message', function(event) {
            var appFrame = document.getElementById(APP_IFRAME_ID);
            if (!appFrame) return;
            if (event.source !== appFrame.contentWindow) return;

            if (event.data.action === 'OPEN_WP_PAYMENT') {
                var productId = event.data.productId;
                var checkoutUrl = '/checkout/?add-to-cart=' + productId + '&custom_mode=app';
                document.getElementById('orasage-checkout-iframe').src = checkoutUrl;
                document.getElementById(MODAL_ID).style.display = 'block';
            }
        });

        document.getElementById('orasage-close-modal').addEventListener('click', function() {
            document.getElementById(MODAL_ID).style.display = 'none';
            document.getElementById('orasage-checkout-iframe').src = '';
            var appWin = document.getElementById(APP_IFRAME_ID).contentWindow;
            if (appWin) {
                appWin.postMessage({ action: 'WP_PAYMENT_FAILED' }, '*');
            }
        });

        document.getElementById(MODAL_ID).addEventListener('click', function(e) {
            if (e.target === this) {
                document.getElementById(MODAL_ID).style.display = 'none';
                document.getElementById('orasage-checkout-iframe').src = '';
                var appWin = document.getElementById(APP_IFRAME_ID).contentWindow;
                if (appWin) {
                    appWin.postMessage({ action: 'WP_PAYMENT_FAILED' }, '*');
                }
            }
        });
    })();
    </script>
    <?php
}

// ============================================================
// 2. 拦截 WooCommerce ThankYou 页面，发送成功信号并关闭 Modal
// ============================================================
add_action('woocommerce_thankyou', 'orasage_handle_payment_success', 10, 1);

function orasage_handle_payment_success($order_id) {
    if (!isset($_GET['custom_mode']) || $_GET['custom_mode'] !== 'app') {
        return;
    }
    ?>
    <script>
    (function() {
        var APP_IFRAME_ID = '<?php echo esc_js(ORASAGE_APP_IFRAME_ID); ?>';
        var MODAL_ID       = 'orasage-payment-modal';

        var appFrame = document.getElementById(APP_IFRAME_ID);
        if (appFrame && appFrame.contentWindow) {
            appFrame.contentWindow.postMessage({
                action: 'WP_PAYMENT_SUCCESS',
                orderId: '<?php echo esc_js($order_id); ?>'
            }, '*');
        }

        var modal = document.getElementById(MODAL_ID);
        if (modal) {
            modal.style.display = 'none';
        }

        var checkoutFrame = document.getElementById('orasage-checkout-iframe');
        if (checkoutFrame) {
            checkoutFrame.src = '';
        }
    })();
    </script>
    <?php
}

// ============================================================
// 3. 注册 REST API 接收报告推送
// ============================================================
add_action('rest_api_init', function () {
    register_rest_route('orasage/v1', '/save-report', [
        'methods'  => 'POST',
        'callback' => 'orasage_save_report',
        'permission_callback' => '__return_true',
    ]);
});

function orasage_save_report($request) {
    $params = $request->get_json_params();

    $email         = sanitize_email($params['email'] ?? '');
    $name          = sanitize_text_field($params['name'] ?? '');
    $planType      = sanitize_text_field($params['planType'] ?? '');
    $price         = sanitize_text_field($params['price'] ?? '');
    $reportContent = wp_kses_post($params['reportContent'] ?? '');
    $sections      = $params['sections'] ?? [];
    $createdAt     = sanitize_text_field($params['createdAt'] ?? '');

    if (empty($email) || empty($reportContent)) {
        return new WP_Error('missing_fields', 'Email and reportContent required', ['status' => 400]);
    }

    // 查找或创建用户（以邮箱为用户名）
    $user = get_user_by('email', $email);
    if (!$user) {
        $username = sanitize_user(strstr($email, '@', true), true);
        if (username_exists($username)) {
            $username = $username . '_' . wp_rand(100, 999);
        }
        $user_id = wp_create_user($username, wp_generate_password(), $email);
        if (is_wp_error($user_id)) {
            return new WP_Error('user_create_failed', 'Failed to create user', ['status' => 500]);
        }
        wp_update_user(['ID' => $user_id, 'display_name' => $name ?: $username]);
    } else {
        $user_id = $user->ID;
    }

    // 保存报告到用户 meta
    $reports = get_user_meta($user_id, 'orasage_reports', true) ?: [];
    $reports[] = [
        'plan_type'  => $planType,
        'price'      => $price,
        'report'     => $reportContent,
        'sections'   => $sections,
        'created_at' => $createdAt ?: current_time('mysql'),
    ];
    update_user_meta($user_id, 'orasage_reports', $reports);

    // 邮件通知
    wp_mail(
        $email,
        '您的 OraSage 命理报告已就绪',
        "您好" . ($name ? " $name" : "") . "，\n\n" .
        "您的 {$planType} 命理报告已完成，登录后可查看。\n\n" .
        "感谢您的使用！\n" .
        home_url()
    );

    return [
        'success' => true,
        'user_id' => $user_id,
        'message' => 'Report saved successfully',
    ];
}
