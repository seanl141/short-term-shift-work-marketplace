import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { APP_NOTICE_BLUE, appNoticeModalStyles } from "./AppNoticeModal";

type Props = {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmDestructive?: boolean;
  dismissOnBackdropPress?: boolean;
};

/** Two-button dialog — replaces Alert with action sheet style buttons. */
export function AppConfirmModal({
  visible,
  title,
  message,
  cancelLabel = "Cancel",
  confirmLabel = "OK",
  onCancel,
  onConfirm,
  confirmDestructive = false,
  dismissOnBackdropPress = true,
}: Props) {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onCancel}
    >
      <View style={appNoticeModalStyles.wrap}>
        <Pressable
          style={appNoticeModalStyles.backdropHit}
          onPress={dismissOnBackdropPress ? onCancel : undefined}
        />
        <View style={appNoticeModalStyles.sheet}>
          <Text style={appNoticeModalStyles.title}>{title}</Text>
          <Text
            style={[
              appNoticeModalStyles.body,
              { marginBottom: 22 },
            ]}
          >
            {message}
          </Text>
          <View style={styles.row}>
            <Pressable
              style={({ pressed }) => [
                styles.secondaryBtn,
                pressed && { opacity: 0.88 },
              ]}
              onPress={onCancel}
            >
              <Text style={styles.secondaryText}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                confirmDestructive && styles.primaryBtnDanger,
                pressed && { opacity: 0.92 },
              ]}
              onPress={onConfirm}
            >
              <Text style={styles.primaryText}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  secondaryText: {
    fontWeight: "900",
    color: "#0F172A",
    fontSize: 16,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    backgroundColor: APP_NOTICE_BLUE,
  },
  primaryBtnDanger: {
    backgroundColor: "#DC2626",
  },
  primaryText: {
    fontWeight: "900",
    color: "#FFFFFF",
    fontSize: 16,
  },
});
