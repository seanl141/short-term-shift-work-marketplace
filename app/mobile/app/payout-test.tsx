import React, { useState } from "react";
import { View, Button, Text, Alert } from "react-native";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "../lib/firebase";

export default function PayoutTest() {
  const [payoutId, setPayoutId] = useState<string | null>(null);

  const create = async () => {
    try {
      const uid = auth.currentUser?.uid;
      if (!uid) return Alert.alert("Not logged in");

      const fn = httpsCallable(functions, "createPayoutRecord");
      const res: any = await fn({
        shiftId: "demo-shift-001",
        employerUid: uid,
        workerUid: uid, 
        amount: 1200, 
        currency: "eur",
      });

      setPayoutId(res.data.payoutId);
      Alert.alert("Created", `payoutId: ${res.data.payoutId}`);
    } catch (e: any) {
      console.error(e);
      Alert.alert("Error", e?.message ?? "Unknown error");
    }
  };

  const markPaid = async () => {
    try {
      if (!payoutId) return Alert.alert("Create payout first");

      const fn = httpsCallable(functions, "markPayoutPaid");
      await fn({ payoutId });

      Alert.alert("Paid", "Payout marked as paid");
    } catch (e: any) {
      console.error(e);
      Alert.alert("Error", e?.message ?? "Unknown error");
    }
  };

  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
      <Text style={{ fontSize: 18, fontWeight: "600" }}>Payout Demo (MVP)</Text>
      <Button title="Create payout record" onPress={create} />
      <Button title="Mark payout as paid" onPress={markPaid} />
      <Text>PayoutId: {payoutId ?? "-"}</Text>
    </View>
  );
}
