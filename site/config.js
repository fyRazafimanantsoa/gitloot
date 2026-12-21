/*
 * REPO TO REVENUE / HANDY SETUP GUIDE
 *
 * ONE PLACE FOR THE POCKETSFLOW CHECKOUT URL.
 * Every "Get the setup guide" link on the site reads this value.
 *
 * The live checkout URL is already set below. Change it here only.
 */
(function () {
  "use strict";

  var CONFIG = {
    CHECKOUT_URL: "https://doorstep.pocketsflow.com/checkout?productId=6b295aaeee36ff2c61386d92"
  };

  window.REPO_TO_REVENUE_CONFIG = CONFIG;

  var links = document.querySelectorAll("[data-checkout]");
  for (var i = 0; i < links.length; i += 1) {
    links[i].setAttribute("href", CONFIG.CHECKOUT_URL);
    links[i].setAttribute("data-pocketsflow-checkout", "");
  }
})();
