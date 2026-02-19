// import { useEffect, useState } from "react";
// import { View, Button, Text, FlatList, StyleSheet } from "react-native";
// import { useRouter } from "expo-router";
// import { getShifts } from "../../../api/shifts";

// export default function ShiftsScreen() {
//   const [shifts, setShifts] = useState<any[]>([]);
//   const router = useRouter();

//   useEffect(() => {
//     (async () => {
//       const data = await getShifts({ status: "posted", limit: 25 });
//       setShifts(data);
//     })();
//   }, []);

//   return (
//     <View style={styles.container}>

//       <Text style={styles.counter}>Shifts Available: {shifts.length}</Text>
//       <Button title="Return Home" onPress={() => router.push("/(app)/home")} />

//       <Button title="View Calendar" onPress={() => router.push("/(app)/calendar")} />

//       {shifts.length === 0 ? (
//         <Text style={styles.empty}>No shifts found</Text>
//       ) : (
//         <FlatList
//           data={shifts}
//           keyExtractor={(item) => item.id}
//           renderItem={({ item }) => (
//             <View style={styles.card}>
//               <Text style={styles.title}>{item.title}</Text>
//               <Text style={styles.detail}>{item.location}</Text>
//               <Text style={styles.detail}>€{item.hourlyRate}/hr</Text>
//               <Text style={styles.status}>Status: {item.status}</Text>
//             </View>
//           )}
//         />
//       )}
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     paddingTop: 60, // pushes content away from notch/status bar
//     paddingHorizontal: 16,
//     backgroundColor: "#f7f4f1",
//   },
//   counter: {
//     fontSize: 20,
//     fontWeight: "600",
//     textAlign: "center",
//     marginBottom: 20,
//   },
//   empty: {
//     textAlign: "center",
//     marginTop: 40,
//     color: "#666",
//   },
//   card: {
//     backgroundColor: "white",
//     padding: 16,
//     borderRadius: 12,
//     marginBottom: 12,
//     shadowColor: "#000",
//     shadowOpacity: 0.08,
//     shadowRadius: 6,
//     elevation: 3,
//   },
//   title: {
//     fontSize: 16,
//     fontWeight: "600",
//   },
//   detail: {
//     marginTop: 4,
//     color: "#555",
//   },
//   status: {
//     marginTop: 6,
//     fontSize: 12,
//     color: "#888",
//   },
// });

import { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getShifts } from "../../../api/shifts";
import { Shift } from "@shiftmarketplace/shared";

const SORT_OPTIONS = ["Newest", "Rate ↑", "Rate ↓"];

export default function ShiftsScreen() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeSort, setActiveSort] = useState("Newest");

  useEffect(() => {
    (async () => {
      setLoading(true);
      const data = await getShifts({ status: "posted", limit: 50 });
      setShifts(data);
      setLoading(false);
    })();
  }, []);

  const filtered = useMemo(() => {
    let result = [...shifts];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) =>
          s.title?.toLowerCase().includes(q) ||
          s.location?.toLowerCase().includes(q) ||
          s.businessName?.toLowerCase().includes(q),
      );
    }

    if (activeSort === "Newest") {
      result.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else if (activeSort === "Rate ↑") {
      result.sort((a, b) => a.hourlyRate - b.hourlyRate);
    } else if (activeSort === "Rate ↓") {
      result.sort((a, b) => b.hourlyRate - a.hourlyRate);
    }

    return result;
  }, [shifts, search, activeSort]);

  const formatTime = (iso: string) => {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleDateString("en-IE", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const renderShift = ({ item }: { item: Shift }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.85}>
      <View style={styles.cardTitleRow}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <View style={styles.postedBadge}>
          <Text style={styles.postedText}>OPEN</Text>
        </View>
      </View>
      <Text style={styles.businessName}>{item.businessName}</Text>

      <View style={styles.divider} />

      <View style={styles.cardDetails}>
        <View style={styles.detailItem}>
          <Text style={styles.detailIcon}>📍</Text>
          <Text style={styles.detailText}>{item.location}</Text>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailIcon}>🕐</Text>
          <Text style={styles.detailText}>{formatTime(item.startTime)}</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.rateContainer}>
          <Text style={styles.rate}>€{item.hourlyRate}</Text>
          <Text style={styles.rateLabel}>/hr</Text>
        </View>
        <TouchableOpacity style={styles.applyButton}>
          <Text style={styles.applyText}>Apply Now</Text>
        </TouchableOpacity>
      </View>

      {item.requiredSkills?.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.skillsRow}
        >
          {item.requiredSkills.map((skill: string, i: number) => (
            <View key={i} style={styles.skillChip}>
              <Text style={styles.skillText}>{skill}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Browse Shifts</Text>
        <Text style={styles.headerSub}>
          {loading ? "Loading..." : `${filtered.length} shifts available`}
        </Text>

        {/* Search */}
        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by title, location, or business..."
            placeholderTextColor="#aac4e0"
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Text style={styles.clearIcon}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Sort Options */}
      <View style={styles.sortRow}>
        <Text style={styles.sortLabel}>Sort by:</Text>
        {SORT_OPTIONS.map((s) => (
          <TouchableOpacity
            key={s}
            style={[
              styles.filterChip,
              activeSort === s && styles.sortChipActive,
            ]}
            onPress={() => setActiveSort(s)}
          >
            <Text
              style={[
                styles.filterText,
                activeSort === s && styles.sortTextActive,
              ]}
            >
              {s}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1d6db5" />
          <Text style={styles.loadingText}>Finding shifts...</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🔎</Text>
          <Text style={styles.emptyTitle}>No shifts found</Text>
          <Text style={styles.emptySubtitle}>Try adjusting your search</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderShift}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f0f2f5",
  },
  header: {
    backgroundColor: "#0f766e",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: -0.5,
  },
  headerSub: {
    fontSize: 13,
    color: "#c8dff2",
    marginTop: 2,
    marginBottom: 12,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  searchIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#ffffff",
  },
  clearIcon: {
    fontSize: 13,
    color: "#c8dff2",
    paddingLeft: 8,
  },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: "#f0f2f5",
  },
  sortLabel: {
    fontSize: 13,
    color: "#666",
    fontWeight: "500",
    marginRight: 4,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#dde3ec",
  },
  sortChipActive: {
    backgroundColor: "#0f766e",
    borderColor: "#0f766e",
  },
  filterText: {
    fontSize: 13,
    color: "#555",
    fontWeight: "500",
  },
  sortTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
    gap: 10,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1a1a2e",
    flex: 1,
  },
  businessName: {
    fontSize: 13,
    color: "#888",
    marginTop: 2,
  },
  postedBadge: {
    backgroundColor: "#e8f5e9",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
  },
  postedText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2e7d32",
    letterSpacing: 0.5,
  },
  divider: {
    height: 1,
    backgroundColor: "#f0f0f0",
    marginVertical: 10,
  },
  cardDetails: {
    flexDirection: "row",
    gap: 16,
    marginBottom: 10,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  detailIcon: {
    fontSize: 13,
  },
  detailText: {
    fontSize: 13,
    color: "#555",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rateContainer: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
  },
  rate: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1a1a2e",
  },
  rateLabel: {
    fontSize: 13,
    color: "#888",
    fontWeight: "500",
  },
  applyButton: {
    backgroundColor: "#0f766e",
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
  },
  applyText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  skillsRow: {
    marginTop: 10,
  },
  skillChip: {
    backgroundColor: "#eef4fb",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 6,
  },
  skillText: {
    fontSize: 12,
    color: "#0f766e",
    fontWeight: "500",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    color: "#888",
    fontSize: 15,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1a1a2e",
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#888",
  },
});
