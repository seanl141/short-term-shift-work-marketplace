import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

const ICON_BG = "#FFFBEB";
const ICON_BORDER = "#FDE68A";
const ICON_COLOR = "#B45309";
const TITLE_COLOR = "#0F172A";
const BODY_COLOR = "#64748B";
const SUBTITLE_COLOR = "#475569";
const OVERLAY = "rgba(15, 23, 42, 0.45)";

type Props = {
  visible: boolean;
  /** Optional shift name for context */
  shiftTitle?: string;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

/**
 * In-app confirmation for withdrawing a pending shift application (replaces system Alert).
 */
export function WithdrawApplicationDialog({
  visible,
  shiftTitle,
  loading,
  onClose,
  onConfirm,
}: Props) {
  const dismissible = !loading;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={dismissible ? onClose : undefined}
    >
      <Pressable
        style={styles.overlay}
        onPress={dismissible ? onClose : undefined}
        accessibilityLabel="Close dialog"
      >
        <Pressable
          style={styles.card}
          onPress={(e) => e.stopPropagation()}
          accessibilityViewIsModal
        >
          <View style={styles.iconCircle} accessibilityElementsHidden>
            <Ionicons name="arrow-undo-outline" size={26} color={ICON_COLOR} />
          </View>

          <Text style={styles.title}>Withdraw your application?</Text>

          {shiftTitle?.trim() ? (
            <Text style={styles.shiftTitle} numberOfLines={2}>
              {shiftTitle.trim()}
            </Text>
          ) : null}

          <Text style={styles.body}>
            The business will no longer see your application. You can apply
            again later if the shift is still open.
          </Text>

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.btnSecondary,
                pressed && dismissible && styles.btnSecondaryPressed,
                !dismissible && styles.btnMuted,
              ]}
              onPress={onClose}
              disabled={!dismissible}
              accessibilityRole="button"
              accessibilityLabel="Keep application"
            >
              <Text style={styles.btnSecondaryText}>Keep application</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.btnPrimary,
                pressed && !loading && styles.btnPrimaryPressed,
                loading && styles.btnMuted,
              ]}
              onPress={onConfirm}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Confirm withdraw application"
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.btnPrimaryText}>Withdraw</Text>
              )}
            </Pressable>
          </View>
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
    backgroundColor: ICON_BG,
    borderWidth: 1.5,
    borderColor: ICON_BORDER,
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
    color: SUBTITLE_COLOR,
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
  actions: {
    marginTop: 22,
    gap: 10,
  },
  btnSecondary: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  btnSecondaryPressed: {
    backgroundColor: "#F8FAFC",
  },
  btnSecondaryText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#334155",
  },
  btnPrimary: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: ICON_COLOR,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
  },
  btnPrimaryPressed: {
    opacity: 0.92,
  },
  btnPrimaryText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  btnMuted: {
    opacity: 0.55,
  },
});
