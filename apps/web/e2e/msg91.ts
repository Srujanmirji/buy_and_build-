import type { Page } from '@playwright/test';

const MSG91_SCRIPT_URL = 'https://verify.msg91.com/otp-provider.js';

/**
 * Serves a stand-in for MSG91's OTP widget, the one third party in sign-in.
 *
 * It "sends" any number and "verifies" any code, answering with the access
 * token the API's dev verifier accepts (`dev:+91…`, AUTH_DEV_BYPASS). Every
 * other step runs for real: the form, the server's send allowance, the token
 * exchange, the session cookie and onboarding.
 */
export async function stubMsg91(page: Page): Promise<void> {
  await page.route(MSG91_SCRIPT_URL, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        window.initSendOTP = function () {
          var phone = '';
          window.sendOtp = function (identifier, success) {
            phone = identifier;
            success({ type: 'success', message: 'e2e-request' });
          };
          window.retryOtp = function (_channel, success) {
            success({ type: 'success', message: 'e2e-request' });
          };
          window.verifyOtp = function (_otp, success) {
            success({ type: 'success', message: 'dev:+' + phone });
          };
        };
      `,
    }),
  );
}
