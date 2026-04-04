import React, { useMemo, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { httpsCallable } from "firebase/functions";
import { useStripe } from "@stripe/stripe-react-native";
import { functions, auth } from "../lib/firebase";
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "../components/AppTextNoticeModal";

export default function PaymentTestScreen() {
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<"unpaid" | "paid">("unpaid");

  const shift = useMemo(
    () => ({
      id: "demo-shift-001",
      title: "Barista Shift (4 hours)",
      employerName: "Cafe Demo",
      workerName: auth.currentUser?.displayName ?? "Worker",
      start: "Today 10:00",
      end: "Today 14:00",
      amountCents: 500, 
      currency: "eur",
    }),
    []
  );

  const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

  const PrimaryButton = ({
    title,
    onPress,
    disabled,
  }: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        backgroundColor: disabled ? "#9ca3af" : "#0f766e",
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: "center",
        marginTop: 12,
      }}
    >
      <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>{title}</Text>
    </Pressable>
  );

  const Badge = ({ label, value }: { label: string; value: string }) => (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 6 }}>
      <Text style={{ color: "#5b554f" }}>{label}</Text>
      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "#f3f4f6" }}>
        <Text style={{ fontWeight: "600" }}>{value}</Text>
      </View>
    </View>
  );

  const payNow = async () => {
    try {
      setLoading(true);

      // 1) Create PaymentIntent (Cloud Function)
      const fn = httpsCallable(functions, "createPaymentIntent");
      const res: any = await fn({ amount: shift.amountCents, currency: shift.currency });
      const clientSecret = res.data.clientSecret as string;

      if (!clientSecret) {
        setNotice({
          title: "Error",
          message: "No clientSecret returned",
          tone: "error",
        });
        return;
      }

      // 2) Init PaymentSheet
      const init = await initPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: "Shift Marketplace",
      });
      if (init.error) {
        setNotice({
          title: "Init failed",
          message: init.error.message,
          tone: "error",
        });
        return;
      }

      // 3) Present PaymentSheet
      const present = await presentPaymentSheet();
      if (present.error) {
        setNotice({
          title: "Payment not completed",
          message: present.error.message,
          tone: "error",
        });
        return;
      }

      setPaymentStatus("paid");
      setNotice({
        title: "Payment successful",
        message: "Employer has paid for the shift.",
        tone: "success",
      });
    } catch (e: any) {
      console.error("PAYMENT ERROR:", e);
      setNotice({
        title: "Error",
        message: e?.message ?? "Unknown error",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, padding: 24, backgroundColor: "#f7f4f1" }}>
      <Text style={{ fontSize: 22, fontWeight: "700", color: "#1d1c1a" }}>Pay for Shift</Text>
      <Text style={{ color: "#5b554f", marginTop: 6 }}>
        Demo flow: employer pays via Stripe PaymentSheet
      </Text>

      <View
        style={{
          marginTop: 16,
          backgroundColor: "#fff",
          borderRadius: 16,
          padding: 18,
          shadowColor: "#000",
          shadowOpacity: 0.08,
          shadowRadius: 10,
          elevation: 3,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#1d1c1a" }}>{shift.title}</Text>
        <Text style={{ marginTop: 6, color: "#5b554f" }}>
          {shift.start} – {shift.end}
        </Text>

        <View style={{ marginTop: 12 }}>
          <Text style={{ color: "#5b554f" }}>Employer: {shift.employerName}</Text>
          <Text style={{ color: "#5b554f" }}>Worker: {shift.workerName}</Text>
          <Text style={{ marginTop: 10, fontSize: 20, fontWeight: "800" }}>{euro(shift.amountCents)}</Text>

          <Badge label="Payment status" value={paymentStatus.toUpperCase()} />
        </View>

        <PrimaryButton
          title={loading ? "Processing..." : paymentStatus === "paid" ? "Paid" : `Pay now (${euro(shift.amountCents)})`}
          onPress={payNow}
          disabled={loading || paymentStatus === "paid"}
        />

        <Text style={{ marginTop: 10, color: "#5b554f", fontSize: 12 }}>
          Use test card 4242 4242 4242 4242 in Stripe PaymentSheet.
        </Text>
      </View>

      <AppTextNoticeModal
        visible={notice !== null}
        title={notice?.title ?? ""}
        message={notice?.message ?? ""}
        tone={notice?.tone ?? "error"}
        onDismiss={() => setNotice(null)}
      />
    </View>
  );
}
