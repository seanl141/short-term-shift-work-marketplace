import { Pressable, StyleSheet, Text, View, Button } from "react-native";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import { auth } from "../../lib/firebase";

export default function HomeScreen() {
  const router = useRouter();
  const user = auth.currentUser;

  const handleLogout = async () => {
    await signOut(auth);
    router.replace("/(auth)/login");
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>You are signed in</Text>
        <Text style={styles.subtitle}>
          Welcome {user?.displayName ?? "there"}!
        </Text>
        <Text style={styles.body}>
          This is a placeholder page for the logged-in experience.
        </Text>
        <View style={{ padding: 16, gap: 12 }}>
          <Button
            title="Browse Shifts"
            onPress={() => router.push("/(app)/shifts")}
          />
          <Button
            title="Post Shift"
            onPress={() => router.push("/(app)/post-shift")}
          />
          <Button
            title="Payment Test"
            onPress={() => router.push("/payment-test")}
          />
          <Button
            title="Payout Demo"
            onPress={() => router.push("/payout-test")}
          />
        </View>
        <Pressable style={styles.button} onPress={handleLogout}>
          <Text style={styles.buttonText}>Log out</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#f7f4f1",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
    color: "#1d1c1a",
  },
  subtitle: {
    marginTop: 8,
    color: "#5b554f",
  },
  body: {
    marginTop: 12,
    color: "#5b554f",
    lineHeight: 20,
  },
  button: {
    marginTop: 24,
    backgroundColor: "#0f766e",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
  },
});
