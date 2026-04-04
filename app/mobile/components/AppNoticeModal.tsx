import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

/**
 * Canonical in-app notice dialog: fade modal, slate scrim, rounded sheet, primary CTA.
 * Prefer this (or styles derived from appNoticeModalStyles) over system Alert for UX consistency.
 */
export const APP_NOTICE_BLUE = "#1D4ED8";

const BLUE = APP_NOTICE_BLUE;

export const appNoticeModalStyles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  backdropHit: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 24,
    paddingHorizontal: 22,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "rgba(29, 78, 216, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 16,
  },
  iconWrapLimit: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "rgba(180, 83, 9, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
  },
  /** Success / positive outcome (e.g. shift completed). */
  iconWrapSuccess: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  /** Neutral “done” (e.g. shift cancelled — completed action, not a celebration). */
  iconWrapMuted: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
    textAlign: "center",
    marginBottom: 10,
  },
  body: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
    textAlign: "center",
    lineHeight: 22,
  },
  bodyIntro: {
    fontSize: 15,
    fontWeight: "600",
    color: "#475569",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 14,
  },
  checklist: {
    alignSelf: "stretch",
    marginBottom: 22,
    paddingHorizontal: 8,
    gap: 10,
  },
  checklistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  checklistBullet: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BLUE,
    marginTop: 2,
  },
  checklistText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  bodySpacingBeforeBtn: {
    marginBottom: 22,
  },
  hint: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: "700",
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 22,
  },
  btn: {
    backgroundColor: BLUE,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  btnText: { fontWeight: "900", color: "#FFFFFF", fontSize: 16 },
});

type AppNoticeModalProps = {
  visible: boolean;
  onDismiss: () => void;
  children: ReactNode;
  primaryLabel?: string;
  dismissOnBackdropPress?: boolean;
};

export function AppNoticeModal({
  visible,
  onDismiss,
  children,
  primaryLabel = "Got it",
  dismissOnBackdropPress = true,
}: AppNoticeModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onDismiss}
    >
      <View style={appNoticeModalStyles.wrap}>
        <Pressable
          style={appNoticeModalStyles.backdropHit}
          onPress={dismissOnBackdropPress ? onDismiss : undefined}
        />
        <View style={appNoticeModalStyles.sheet}>
          {children}
          <Pressable
            style={({ pressed }) => [
              appNoticeModalStyles.btn,
              pressed && { opacity: 0.92 },
            ]}
            onPress={onDismiss}
          >
            <Text style={appNoticeModalStyles.btnText}>{primaryLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
