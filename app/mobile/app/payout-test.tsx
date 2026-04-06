import React, { useMemo, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "../lib/firebase";
import {
  AppTextNoticeModal,
  type TextNoticeTone,
} from "../components/AppTextNoticeModal";

type PayoutStatus = "none" | "pending" | "paid";

export default function PayoutTest() {
  const uid = auth.currentUser?.uid ?? "unknown";

  const shift = useMemo(
    () => ({
      id: "demo-shift-001",
      title: "Barista Shift (4 hours)",
      employerName: "Cafe Demo",
      workerName: auth.currentUser?.displayName ?? "Worker",
      amountCents: 1200,
      currency: "eur",
      start: "Today 10:00",
      end: "Today 14:00",
    }),
    [],
  );

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [paymentStatus, setPaymentStatus] = useState<"unpaid" | "paid">("paid");
  const [payoutStatus, setPayoutStatus] = useState<PayoutStatus>("none");
  const [payoutId, setPayoutId] = useState<string | null>(null);
  const [settlementMode, setSettlementMode] = useState<
    "mock" | "stripe" | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
    title: string;
    message: string;
    tone: TextNoticeTone;
  } | null>(null);

  const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

  const markCompleted = async () => {
    try {
      setLoading(true);
      const fn = httpsCallable(functions, "createPayoutRecord");
      const res: any = await fn({
        shiftId: shift.id,
        employerUid: uid,
        workerUid: uid,
        amount: shift.amountCents,
        currency: shift.currency,
      });

      setPayoutId(res.data.payoutId);
      setPayoutStatus("pending");
      setNotice({
        title: "Shift completed",
        message: "Payout record created (Pending).",
        tone: "success",
      });
    } catch (e: any) {
      console.error(e);
      setNotice({
        title: "Error",
        message: e?.message ?? "Unknown error",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const settleWorker = async () => {
    try {
      if (!payoutId) {
        setNotice({
          title: "Missing payout",
          message: "Mark shift completed first.",
          tone: "warning",
        });
        return;
      }

      const fn = httpsCallable(functions, "issuePayoutToWorker");
      const res: any = await fn({ payoutId });

      const mode = (res.data?.mode ?? "mock") as "mock" | "stripe";
      setSettlementMode(mode);

      setPayoutStatus("paid");
      setNotice({
        title: "Settled",
        message: `Payout marked as paid (${mode})`,
        tone: "success",
      });
    } catch (e: any) {
      console.error(e);
      setNotice({
        title: "Error",
        message: e?.message ?? "Unknown error",
        tone: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const resetDemo = () => {
    setPayoutId(null);
    setPayoutStatus("none");
    setSettlementMode(null);
  };

  const Badge = ({ label, value }: { label: string; value: string }) => (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
        alignItems: "center",
        marginTop: 6,
      }}
    >
      <Text style={{ color: "#5b554f" }}>{label}</Text>
      <View
        style={{
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: 999,
          backgroundColor: "#f3f4f6",
        }}
      >
        <Text style={{ fontWeight: "600" }}>{value}</Text>
      </View>
    </View>
  );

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
        marginTop: 10,
      }}
    >
      <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>
        {title}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, padding: 24, backgroundColor: "#f7f4f1" }}>
      <Text style={{ fontSize: 22, fontWeight: "700", color: "#1d1c1a" }}>
        Shift Settlement
      </Text>
      <Text style={{ color: "#5b554f", marginTop: 6 }}>
        Demo flow: paid shift → create payout → issue payout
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
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#1d1c1a" }}>
          {shift.title}
        </Text>
        <Text style={{ marginTop: 6, color: "#5b554f" }}>
          {shift.start} – {shift.end}
        </Text>

        <View style={{ marginTop: 12 }}>
          <Text style={{ color: "#5b554f" }}>
            Employer: {shift.employerName}
          </Text>
          <Text style={{ color: "#5b554f" }}>Worker: {shift.workerName}</Text>
          <Text style={{ marginTop: 6, fontSize: 18, fontWeight: "700" }}>
            {euro(shift.amountCents)}
          </Text>

          <Badge label="Payment" value={paymentStatus.toUpperCase()} />
          <Badge
            label="Payout"
            value={
              payoutStatus === "none"
                ? "NOT CREATED"
                : payoutStatus.toUpperCase()
            }
          />
          {payoutId ? (
            <Text style={{ marginTop: 8, color: "#5b554f" }}>
              Payout ID: {payoutId}
            </Text>
          ) : null}
          {settlementMode ? (
            <Text style={{ marginTop: 8, color: "#5b554f" }}>
              Settlement mode: {settlementMode.toUpperCase()}
            </Text>
          ) : null}
        </View>

        <PrimaryButton
          title={loading ? "Working..." : "Mark shift completed"}
          onPress={markCompleted}
          disabled={loading || payoutStatus !== "none"}
        />
        <PrimaryButton
          title={loading ? "Working..." : "Settle worker"}
          onPress={settleWorker}
          disabled={loading || payoutStatus !== "pending"}
        />
        <PrimaryButton
          title="Reset demo"
          onPress={resetDemo}
          disabled={loading}
        />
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
