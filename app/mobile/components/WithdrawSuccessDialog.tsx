import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const OK_BG = "#ECFDF5";
const OK_BORDER = "#BBF7D0";
const OK_ICON = "#16A34A";
const TITLE_COLOR = "#0F172A";
const BODY_COLOR = "#64748B";
const OVERLAY = "rgba(15, 23, 42, 0.45)";
const BTN_BLUE = "#1D4ED8";

type Props = {
  visible: boolean;
  shiftTitle?: string;
  onDismiss: () => void;
};

/**
 * Shown after a worker successfully withdraws a pending application.
 */
export function WithdrawSuccessDialog({
  visible,
  shiftTitle,
  onDismiss,
}: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <Pressable
        style={styles.overlay}
        onPress={onDismiss}
        accessibilityLabel="Close"
      >
        <Pressable
          style={styles.card}
          onPress={(e) => e.stopPropagation()}
          accessibilityViewIsModal
        >
          <View style={styles.iconCircle} accessibilityElementsHidden>
            <Ionicons
              name="checkmark-circle"
              size={32}
              color={OK_ICON}
            />
          </View>

          <Text style={styles.title}>You have withdrawn</Text>

          {shiftTitle?.trim() ? (
            <Text style={styles.shiftTitle} numberOfLines={2}>
              {shiftTitle.trim()}
            </Text>
          ) : null}

          <Text style={styles.body}>
            Your application is no longer visible to the business. If this
            shift stays open, you can tap Apply for shift to send a new one.
          </Text>

          <Pressable
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.primaryBtnPressed,
            ]}
            onPress={onDismiss}
            accessibilityRole="button"
            accessibilityLabel="Got it"
          >
            <Text style={styles.primaryBtnText}>Got it</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: OVERLAY,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
  iconCircle: {
    alignSelf: "center",
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: OK_BG,
    borderWidth: 1.5,
    borderColor: OK_BORDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: "900",
    color: TITLE_COLOR,
    textAlign: "center",
    lineHeight: 26,
  },
  shiftTitle: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: "800",
    color: "#475569",
    textAlign: "center",
    lineHeight: 21,
  },
  body: {
    marginTop: 14,
    fontSize: 15,
    fontWeight: "600",
    color: BODY_COLOR,
    textAlign: "center",
    lineHeight: 22,
  },
  primaryBtn: {
    marginTop: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: BTN_BLUE,
    alignItems: "center",
  },
  primaryBtnPressed: {
    opacity: 0.92,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#FFFFFF",
  },
});
