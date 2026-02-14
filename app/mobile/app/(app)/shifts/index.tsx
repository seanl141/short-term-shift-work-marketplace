import { useEffect, useState } from "react";
import { View, Button, Text, FlatList, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { getShifts } from "../../../api/shifts";

export default function ShiftsScreen() {
  const [shifts, setShifts] = useState<any[]>([]);
  const router = useRouter();

  useEffect(() => {
    (async () => {
      const data = await getShifts({ status: "posted", limit: 25 });
      setShifts(data);
    })();
  }, []);

  return (
    <View style={styles.container}>
      
      <Text style={styles.counter}>Shifts Available: {shifts.length}</Text>
      <Button title="Return Home" onPress={() => router.push("/(app)/home")} />

      <Button title="View Calendar" onPress={() => router.push("/(app)/calendar")} />

      {shifts.length === 0 ? (
        <Text style={styles.empty}>No shifts found</Text>
      ) : (
        <FlatList
          data={shifts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.detail}>{item.location}</Text>
              <Text style={styles.detail}>€{item.hourlyRate}/hr</Text>
              <Text style={styles.status}>Status: {item.status}</Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 60, // pushes content away from notch/status bar
    paddingHorizontal: 16,
    backgroundColor: "#f7f4f1",
  },
  counter: {
    fontSize: 20,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 20,
  },
  empty: {
    textAlign: "center",
    marginTop: 40,
    color: "#666",
  },
  card: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  detail: {
    marginTop: 4,
    color: "#555",
  },
  status: {
    marginTop: 6,
    fontSize: 12,
    color: "#888",
  },
});
