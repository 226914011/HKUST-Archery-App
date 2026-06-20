import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';

export default function ScorePadScreen() {
  const [currentArrows, setCurrentArrows] = useState<string[]>([]);
  
  const addScore = (val: string) => {
    if (currentArrows.length < 6) {
      setCurrentArrows([...currentArrows, val]);
    }
  };

  const removeLast = () => {
    setCurrentArrows(currentArrows.slice(0, -1));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Score Pad (18m / 30m / 50m / 70m)</Text>
      
      <View style={styles.scoreDisplay}>
        <Text style={styles.scoreText}>
          {currentArrows.length === 0 ? 'Shoot your arrows' : currentArrows.join(' - ')}
        </Text>
      </View>

      <View style={styles.grid}>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#ffe600' }]} onPress={() => addScore('10')}><Text style={styles.darkText}>10</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#ffe600' }]} onPress={() => addScore('9')}><Text style={styles.darkText}>9</Text></TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#ff3333' }]} onPress={() => addScore('8')}><Text style={styles.lightText}>8</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#ff3333' }]} onPress={() => addScore('7')}><Text style={styles.lightText}>7</Text></TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#33ccff' }]} onPress={() => addScore('6')}><Text style={styles.darkText}>6</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#33ccff' }]} onPress={() => addScore('5')}><Text style={styles.darkText}>5</Text></TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#000000' }]} onPress={() => addScore('4')}><Text style={styles.lightText}>4</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#000000' }]} onPress={() => addScore('3')}><Text style={styles.lightText}>3</Text></TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ccc' }]} onPress={() => addScore('2')}><Text style={styles.darkText}>2</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#ccc' }]} onPress={() => addScore('1')}><Text style={styles.darkText}>1</Text></TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity style={[styles.btn, { backgroundColor: '#33cc33', flex: 2 }]} onPress={() => addScore('M')}><Text style={styles.lightText}>M (Miss)</Text></TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity style={styles.undoBtn} onPress={removeLast}>
        <Text style={styles.lightText}>Undo Last</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#fcfcfc' },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  scoreDisplay: {
    height: 60,
    backgroundColor: '#eee',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20
  },
  scoreText: { fontSize: 24, fontWeight: 'bold', letterSpacing: 2 },
  grid: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  btn: {
    flex: 1,
    marginHorizontal: 6,
    height: 70,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  darkText: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  lightText: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  undoBtn: { backgroundColor: '#666', height: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 10 }
});