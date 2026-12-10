
import React, { useState, useRef, useEffect } from 'react';

import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  StatusBar,
  Keyboard,
  useWindowDimensions,
} from 'react-native';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '')
  .trim()
  .replace(/\/+$/, '');

console.log('[MediBot] Configured API_URL:', API_URL || '(not set)');

const welcomeMessages = [
  {
    id: '1',
    text: 'Hello! 👋 I am MediBot, your AI medical information assistant.',
    sender: 'bot',
  },
  {
    id: '2',
    text: 'How can I help you today?',
    sender: 'bot',
  },
];

const predefinedQuestions = [
  'What are common cold vs flu symptoms?',
  'How can I manage a mild fever at home?',
  'When should I see a doctor for a headache?',
  'What are early signs of dehydration?',
];

export default function App() {
  const { width } = useWindowDimensions();
  const isWideScreen = width >= 768;
  const [activeTab, setActiveTab] = useState('chat');

  // Chat states
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState(welcomeMessages);
  const [loading, setLoading] = useState(false);
  const [showQuickQuestions, setShowQuickQuestions] = useState(true);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const flatListRef = useRef(null);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboardVisible(false)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Medicine states
  const [medicineName, setMedicineName] = useState('');
  const [medicines, setMedicines] = useState([]);
  const [medicineLoading, setMedicineLoading] = useState(false);
  const [medicineError, setMedicineError] = useState('');
  const [selectedMedicine, setSelectedMedicine] = useState(null);

  // Shared fetch helper with URL, HTTP status, and safe JSON error logging
  const fetchJson = async (url, options = {}) => {
    if (!API_URL) {
      throw new Error(
        'EXPO_PUBLIC_API_URL is not set. Run "npx expo start -c" to reload .env.'
      );
    }

    const method = options.method || 'GET';
    console.log(`[MediBot] ${method} ${url}`);

    const response = await fetch(url, options);
    const rawText = await response.text();
    console.log(`[MediBot] Response ${response.status} from ${url}`);

    let data = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch (parseError) {
        console.error(
          `[MediBot] Non-JSON response (${response.status}):`,
          rawText.slice(0, 300)
        );
      }
    }

    if (!response.ok) {
      console.error(
        `[MediBot] HTTP error ${response.status}:`,
        data?.detail || rawText.slice(0, 300) || 'Empty error body'
      );
      throw new Error(data?.detail || `Server error (${response.status})`);
    }

    if (!data) {
      throw new Error('Invalid or empty JSON response from server.');
    }

    return data;
  };

  // Send chat message
  const sendMessage = async (overrideQuestion) => {
    const rawText =
      typeof overrideQuestion === 'string' ? overrideQuestion : message;
    if (!rawText.trim() || loading) return;

    const question = rawText.trim();
    const recentHistory = messages.slice(-10).map((item) => ({
      sender: item.sender,
      text: item.text,
    }));

    setMessages((previous) => [
      ...previous,
      {
        id: Date.now().toString(),
        text: question,
        sender: 'user',
      },
    ]);

    if (typeof overrideQuestion !== 'string') {
      setMessage('');
    }
    setShowQuickQuestions(false);
    setLoading(true);

    try {
      const data = await fetchJson(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          question,
          history: recentHistory,
        }),
      });

      if (!data.answer) {
        throw new Error('The server returned an empty answer.');
      }

      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 1).toString(),
          text: data.answer,
          sender: 'bot',
        },
      ]);

    } catch (error) {
      console.error('[MediBot] Chat error:', error?.message || error);

      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 2).toString(),
          text: !API_URL
            ? 'Backend URL is missing. Please restart Expo with: npx expo start -c'
            : 'Unable to connect right now. Please try again.',
          sender: 'bot',
        },
      ]);

    } finally {
      setLoading(false);
    }
  };

  // Clear chat
  const clearChat = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Clear all chat messages?')) {
        setMessages([...welcomeMessages]);
      }
      return;
    }

    Alert.alert('Clear conversation', 'Clear all chat messages?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => setMessages([...welcomeMessages]),
      },
    ]);
  };

  // Search medicine using FastAPI
  const searchMedicine = async () => {
    const name = medicineName.trim();

    if (!name || medicineLoading) return;

    setMedicineLoading(true);
    setMedicineError('');
    setMedicines([]);
    setSelectedMedicine(null);

    try {
      const data = await fetchJson(
        `${API_URL}/api/medicines/${encodeURIComponent(name)}`
      );

      setMedicines(data.medicines || []);

      if (!data.medicines?.length) {
        setMedicineError('No matching medicine information found.');
      }

    } catch (error) {
      console.error('[MediBot] Medicine search error:', error?.message || error);

      setMedicineError(
        error.message || 'Unable to connect to medicine database.'
      );

    } finally {
      setMedicineLoading(false);
    }
  };

  // Display medicine information fields
  const renderMedicineSection = (title, values) => {
    if (!values || values.length === 0) return null;

    return (
      <View style={styles.detailSection}>
        <Text style={styles.detailTitle}>{title}</Text>

        {values.map((value, index) => (
          <Text key={index} style={styles.detailText}>
            {value}
          </Text>
        ))}
      </View>
    );
  };

  // Render formatted bot text with **bold** and [RED]...[/RED] highlights
  const renderFormattedText = (text) => {
    const normalized = text
      .replace(/^\s*#{1,6}\s+(.+)$/gm, '**$1**')
      .replace(/^\s*[-*•]\s+/gm, '• ');
    const parts = normalized.split(/(\[RED\][\s\S]*?\[\/RED\]|\*\*[^*\n]+\*\*)/g);

    return parts.map((part, index) => {
      if (!part) return null;

      if (part.startsWith('[RED]') && part.endsWith('[/RED]')) {
        const content = part.slice(5, -6).replace(/\*/g, '');
        return (
          <Text key={index} style={styles.redBoldText}>
            {content}
          </Text>
        );
      }

      if (part.startsWith('**') && part.endsWith('**')) {
        const content = part.slice(2, -2).replace(/\*/g, '');
        return (
          <Text key={index} style={styles.boldText}>
            {content}
          </Text>
        );
      }

      return <Text key={index}>{part.replace(/\*/g, '')}</Text>;
    });
  };

  // Chat message UI
  const renderMessage = ({ item }) => {
    const isBot = item.sender === 'bot';

    return (
      <View
        style={[
          styles.messageBubble,
          isBot ? styles.botBubble : styles.userBubble,
        ]}
      >
        {isBot && (
          <Text style={styles.senderLabel}>MediBot</Text>
        )}

        <Text
          style={[
            styles.messageText,
            !isBot && styles.userMessageText,
          ]}
        >
          {isBot ? renderFormattedText(item.text) : item.text}
        </Text>
      </View>
    );
  };

  // Chat screen
  const renderChatScreen = () => (
    <>
      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>MediBot</Text>
          <Text style={styles.subtitle}>AI Medical Assistant</Text>
        </View>

        <TouchableOpacity onPress={clearChat}>
          <Text style={styles.clearButton}>Clear chat</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.notice}>
        <Text style={styles.noticeText}>
          General medical information only. Not a substitute for professional care.
        </Text>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.chatArea}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: true })
        }
      />

      {loading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color="#087F75" />
          <Text style={styles.loadingText}>
            MediBot is thinking...
          </Text>
        </View>
      )}

      {showQuickQuestions && (
        <View style={styles.quickQuestionsBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.quickQuestionsContent}
          >
            {predefinedQuestions.map((q, index) => (
              <TouchableOpacity
                key={index}
                style={styles.quickChip}
                onPress={() => sendMessage(q)}
                disabled={loading}
              >
                <Text style={styles.quickChipText}>{q}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      <View
        style={[
          styles.inputArea,
          Platform.OS === 'android' && {
            paddingBottom: keyboardVisible ? 10 : 52,
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.quickToggleButton,
            showQuickQuestions && styles.quickToggleButtonActive,
          ]}
          onPress={() => setShowQuickQuestions((prev) => !prev)}
          disabled={loading}
        >
          <Text
            style={[
              styles.quickToggleText,
              showQuickQuestions && styles.quickToggleTextActive,
            ]}
          >
            ?
          </Text>
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Ask a medical question..."
          placeholderTextColor="#8A9A9A"
          value={message}
          onChangeText={setMessage}
          onKeyPress={(e) => {
            if (
              Platform.OS === 'web' &&
              e.nativeEvent.key === 'Enter' &&
              !e.nativeEvent.shiftKey
            ) {
              e.preventDefault();
              sendMessage();
            }
          }}
          multiline
          maxLength={2000}
          editable={!loading}
        />

        <TouchableOpacity
          style={[
            styles.sendButton,
            (loading || !message.trim()) && styles.disabledButton,
          ]}
          onPress={() => sendMessage()}
          disabled={loading || !message.trim()}
        >
          <Text style={styles.sendText}>↑</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  // Medicine information screen
  const renderMedicineScreen = () => (
    <ScrollView
      style={styles.medicineContainer}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.medicineHeader}>
        <Text style={styles.medicineHeading}>
          Medicine Information
        </Text>

        <Text style={styles.medicineSubtitle}>
          Search medicines and explore their available information.
        </Text>
      </View>

      <View style={styles.searchArea}>
        <TextInput
          style={styles.searchInput}
          placeholder="Enter medicine name..."
          placeholderTextColor="#8A9A9A"
          value={medicineName}
          onChangeText={setMedicineName}
          onSubmitEditing={searchMedicine}
          returnKeyType="search"
          maxLength={100}
        />

        <TouchableOpacity
          style={[
            styles.searchButton,
            (!medicineName.trim() || medicineLoading) &&
            styles.disabledButton,
          ]}
          onPress={searchMedicine}
          disabled={!medicineName.trim() || medicineLoading}
        >
          <Text style={styles.searchButtonText}>Search</Text>
        </TouchableOpacity>
      </View>

      {medicineLoading && (
        <View style={styles.medicineLoading}>
          <ActivityIndicator size="large" color="#087F75" />
          <Text style={styles.loadingText}>
            Searching medicine database...
          </Text>
        </View>
      )}

      {!!medicineError && (
        <Text style={styles.errorText}>{medicineError}</Text>
      )}

      {!medicineLoading && medicines.length > 0 && (
        <View>
          <Text style={styles.resultsHeading}>
            Search Results ({medicines.length})
          </Text>

          {medicines.map((item, index) => (
            <TouchableOpacity
              key={index}
              style={[
                styles.medicineCard,
                selectedMedicine === index && styles.selectedCard,
              ]}
              onPress={() =>
                setSelectedMedicine(
                  selectedMedicine === index ? null : index
                )
              }
            >
              <Text style={styles.medicineName}>
                {item.brand_name?.[0] ||
                  item.generic_name?.[0] ||
                  'Medicine'}
              </Text>

              <Text style={styles.genericName}>
                Generic: {item.generic_name?.join(', ') || 'Not listed'}
              </Text>

              {!!item.manufacturer?.length && (
                <Text style={styles.genericName}>
                  Manufacturer: {item.manufacturer[0]}
                </Text>
              )}

              <Text style={styles.viewDetails}>
                {selectedMedicine === index
                  ? 'Hide details ↑'
                  : 'View details ↓'}
              </Text>

              {selectedMedicine === index && (
                <View style={styles.medicineDetails}>
                  {renderMedicineSection(
                    'Active Ingredients',
                    item.active_ingredient
                  )}

                  {renderMedicineSection('Purpose', item.purpose)}

                  {renderMedicineSection('Uses', item.uses)}

                  {renderMedicineSection(
                    'Side Effects',
                    item.side_effects
                  )}

                  {renderMedicineSection(
                    'Warnings',
                    item.warnings
                  )}

                  {renderMedicineSection(
                    'Precautions',
                    item.precautions
                  )}

                  {renderMedicineSection(
                    'Drug Interactions',
                    item.interactions
                  )}

                  {renderMedicineSection(
                    'Do Not Use',
                    item.do_not_use
                  )}

                  <Text style={styles.sourceText}>
                    Source: {item.source}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.medicineNotice}>
        <Text style={styles.noticeText}>
          Medicine information is for educational purposes only.
          It does not replace advice from a doctor or pharmacist.
          Never start, stop, or change medication based only on this app.
        </Text>
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView
      style={[
        styles.container,
        Platform.OS === 'web' && isWideScreen && styles.webOuterContainer,
      ]}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior="padding"
        enabled={Platform.OS !== 'web'}
      >
        <View
          style={[
            styles.appShell,
            isWideScreen && styles.appShellWide,
          ]}
        >
          {/* Top Navigation */}
          <View style={styles.topNavigation}>
            <TouchableOpacity
              style={[
                styles.topTab,
                activeTab === 'chat' && styles.activeTopTab,
              ]}
              onPress={() => setActiveTab('chat')}
            >
              <Text
                style={[
                  styles.topTabText,
                  activeTab === 'chat' && styles.activeTopTabText,
                ]}
              >
                ◉ Chat
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.topTab,
                activeTab === 'medicines' && styles.activeTopTab,
              ]}
              onPress={() => setActiveTab('medicines')}
            >
              <Text
                style={[
                  styles.topTabText,
                  activeTab === 'medicines' && styles.activeTopTabText,
                ]}
              >
                ✚ Medicines
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.screen}>
            {activeTab === 'chat'
              ? renderChatScreen()
              : renderMedicineScreen()}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Application styles
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5FAF9',
  },

  webOuterContainer: {
    backgroundColor: '#EBF3F1',
  },

  appShell: {
    flex: 1,
    width: '100%',
    backgroundColor: '#F5FAF9',
  },

  appShellWide: {
    maxWidth: 960,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#DCE8E5',
  },

  screen: {
    flex: 1,
  },

  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E7EFED',
  },

  logo: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#087F75',
  },

  subtitle: {
    fontSize: 12,
    color: '#71817E',
    marginTop: 3,
  },

  clearButton: {
    color: '#087F75',
    fontSize: 13,
    fontWeight: '600',
  },

  notice: {
    backgroundColor: '#E8F4F1',
    margin: 14,
    padding: 11,
    borderRadius: 10,
  },

  noticeText: {
    color: '#356C64',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },

  chatArea: {
    padding: 16,
    flexGrow: 1,
  },

  messageBubble: {
    maxWidth: '85%',
    padding: 14,
    borderRadius: 17,
    marginBottom: 12,
  },

  botBubble: {
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
  },

  userBubble: {
    backgroundColor: '#087F75',
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },

  senderLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#087F75',
    marginBottom: 5,
  },

  messageText: {
    fontSize: 15,
    color: '#253B38',
    lineHeight: 22,
  },

  boldText: {
    fontWeight: '700',
    color: '#172B28',
  },

  redBoldText: {
    fontWeight: '700',
    color: '#D92D20',
  },

  userMessageText: {
    color: '#FFFFFF',
  },

  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 10,
    gap: 8,
  },

  loadingText: {
    color: '#71817E',
    fontSize: 13,
  },

  quickQuestionsBar: {
    backgroundColor: '#FAFDFC',
    borderTopWidth: 1,
    borderTopColor: '#E7EFED',
    paddingVertical: 8,
  },

  quickQuestionsContent: {
    paddingHorizontal: 12,
    gap: 8,
  },

  quickChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBE3DF',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },

  quickChipText: {
    color: '#087F75',
    fontSize: 13,
    fontWeight: '500',
  },

  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E7EFED',
  },

  quickToggleButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EEF6F4',
    borderWidth: 1,
    borderColor: '#CBE3DF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },

  quickToggleButtonActive: {
    backgroundColor: '#087F75',
    borderColor: '#087F75',
  },

  quickToggleText: {
    color: '#087F75',
    fontSize: 17,
    fontWeight: 'bold',
  },

  quickToggleTextActive: {
    color: '#FFFFFF',
  },

  input: {
    flex: 1,
    backgroundColor: '#F2F7F6',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 15,
    maxHeight: 100,
    color: '#253B38',
  },

  sendButton: {
    width: 46,
    height: 46,
    backgroundColor: '#087F75',
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 9,
  },

  disabledButton: {
    opacity: 0.5,
  },

  sendText: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: 'bold',
  },

  topNavigation: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E7EFED',
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 10 : 12,
    paddingBottom: 10,
    gap: 10,
  },

  topTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F2F7F6',
    alignItems: 'center',
    justifyContent: 'center',
  },

  activeTopTab: {
    backgroundColor: '#087F75',
  },

  topTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#647571',
  },

  activeTopTabText: {
    color: '#FFFFFF',
  },

  // Medicine screen styles
  medicineContainer: {
    flex: 1,
    padding: 18,
  },

  medicineHeader: {
    marginTop: 15,
    marginBottom: 22,
  },

  medicineHeading: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#087F75',
  },

  medicineSubtitle: {
    fontSize: 14,
    color: '#71817E',
    marginTop: 7,
    lineHeight: 21,
  },

  searchArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },

  searchInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE9E5',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 14,
    color: '#253B38',
  },

  searchButton: {
    backgroundColor: '#087F75',
    borderRadius: 12,
    paddingHorizontal: 17,
    paddingVertical: 15,
  },

  searchButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },

  resultsHeading: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#253B38',
    marginBottom: 12,
  },

  medicineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#E7EFED',
  },

  selectedCard: {
    borderColor: '#087F75',
  },

  medicineName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#087F75',
  },

  genericName: {
    fontSize: 13,
    color: '#71817E',
    marginTop: 5,
  },

  viewDetails: {
    color: '#087F75',
    fontWeight: '600',
    fontSize: 13,
    marginTop: 12,
  },

  medicineDetails: {
    borderTopWidth: 1,
    borderTopColor: '#E7EFED',
    marginTop: 14,
    paddingTop: 10,
  },

  detailSection: {
    marginBottom: 15,
  },

  detailTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#253B38',
    marginBottom: 6,
  },

  detailText: {
    fontSize: 13,
    color: '#526560',
    lineHeight: 21,
    marginBottom: 5,
  },

  sourceText: {
    fontSize: 11,
    color: '#71817E',
    marginTop: 10,
  },

  medicineLoading: {
    alignItems: 'center',
    padding: 25,
    gap: 10,
  },

  errorText: {
    color: '#C0392B',
    textAlign: 'center',
    padding: 15,
  },

  medicineNotice: {
    backgroundColor: '#E8F4F1',
    borderRadius: 12,
    padding: 13,
    marginTop: 12,
    marginBottom: 20,
  },
});
