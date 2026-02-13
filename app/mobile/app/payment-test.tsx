import React, { useState } from "react";
import { View, Button, Alert } from "react-native";
import { httpsCallable } from "firebase/functions";
import { useStripe } from "@stripe/stripe-react-native";
import { functions } from "../lib/firebase";

export default function PaymentTestScreen() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [loading, setLoading] = useState(false);

  const onPay = async () => {
    try {
      setLoading(true);

      const fn = httpsCallable(functions, "createPaymentIntent");
      const res: any = await fn({ amount: 500, currency: "eur" }); 
      const clientSecret = res.data.clientSecret as string;

      if (!clientSecret) {
        Alert.alert("Error", "No clientSecret returned");
        return;
      }

      const init = await initPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: "Shift Marketplace",
      });

      if (init.error) {
        Alert.alert("Init failed", init.error.message);
        return;
      }

      const present = await presentPaymentSheet();
      if (present.error) {
        Alert.alert("Payment not completed", present.error.message);
        return;
      }

      Alert.alert("Success", "Payment completed!");
    } catch (e: any) {
      console.error("PAYMENT ERROR:", e);
      Alert.alert("Error", e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  };

    return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
        <View style={{ width: "100%", maxWidth: 420 }}>
        <Button
            title={loading ? "Processing..." : "Pay €5 (Test)"}
            onPress={onPay}
            disabled={loading}
        />
        </View>
    </View>
    );
}
