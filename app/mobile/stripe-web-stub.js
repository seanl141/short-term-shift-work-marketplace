/**
 * Web stub for @stripe/stripe-react-native. The native Stripe SDK is not supported on web;
 * this stub allows the app to build and run on web without payment UI (payment flows require native).
 */
const React = require("react");

function StripeProvider({ children }) {
  return React.createElement(React.Fragment, null, children);
}

function useStripe() {
  return {
    initPaymentSheet: async () => {},
    presentPaymentSheet: async () => ({ error: { message: "Stripe is not supported on web. Use the mobile app for payments." } }),
  };
}

module.exports = { StripeProvider, useStripe };
