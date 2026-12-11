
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
  Image,
} from 'react-native';

const healthoraLogo = require('./assets/healthora-logo.png');
const healthoraIcon = require('./assets/healthora-icon.png');

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '')
  .trim()
  .replace(/\/+$/, '');

console.log('[Healthora] Configured API_URL:', API_URL || '(not set)');

const welcomeMessages = [
  {
    id: '1',
    text: 'Welcome to Healthora! Your AI-powered health information companion.',
    sender: 'bot',
  },
  {
    id: '2',
    text: 'Smarter Health. Better Care. How can I help you today?',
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
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'Healthora – Smarter Health. Better Care.';
      let metaDesc = document.querySelector('meta[name="description"]');
      if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.setAttribute('name', 'description');
        document.head.appendChild(metaDesc);
      }
      metaDesc.setAttribute(
        'content',
        'Healthora — Your AI-powered health information companion. Smarter Health. Better Care.'
      );
    }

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
    console.log(`[Healthora] ${method} ${url}`);

    const response = await fetch(url, options);
    const rawText = await response.text();
    console.log(`[Healthora] Response ${response.status} from ${url}`);

    let data = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch (parseError) {
        console.error(
          `[Healthora] Non-JSON response (${response.status}):`,
          rawText.slice(0, 300)
        );
      }
    }

    if (!response.ok) {
      console.error(
        `[Healthora] HTTP error ${response.status}:`,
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
      console.error('[Healthora] Chat error:', error?.message || error);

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
      console.error('[Healthora] Medicine search error:', error?.message || error);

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
          <View style={styles.senderRow}>
            <Image
              source={healthoraIcon}
              style={styles.senderIcon}
              resizeMode="contain"
            />
            <Text style={styles.senderLabel}>Healthora</Text>
          </View>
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
        <View style={styles.headerBrand}>
          <Image
            source={healthoraIcon}
            style={styles.headerIcon}
            resizeMode="contain"
          />
          <View>
            <View style={styles.headerTitleRow}>
              <Text style={styles.logo}>Healthora</Text>
              <View style={styles.onlineBadge}>
                <View style={styles.onlineDot} />
                <Text style={styles.onlineText}>Online</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>Smarter Health. Better Care.</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.clearButtonWrap} onPress={clearChat}>
          <Text style={styles.clearButton}>Clear chat</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.notice}>
        <Text style={styles.noticeText}>
          General health information only — not a substitute for professional medical diagnosis or treatment. For emergencies, seek immediate medical help.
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
          <ActivityIndicator color="#16A69A" />
          <Text style={styles.loadingText}>
            Healthora is thinking...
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
          Healthora Medicine Guide
        </Text>

        <Text style={styles.medicineSubtitle}>
          Search medicines and explore verified composition, usage, warnings, and side effects.
        </Text>
      </View>

      <View style={styles.searchArea}>
        <TextInput
          style={styles.searchInput}
          placeholder="Enter medicine name (e.g., Paracetamol, Dolo 650)..."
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
          <ActivityIndicator size="large" color="#16A69A" />
          <Text style={styles.loadingText}>
            Searching Healthora medicine database...
          </Text>
        </View>
      )}

      {!!medicineError && (
        <Text style={styles.errorText}>{medicineError}</Text>
      )}

      {!medicineLoading && !medicineError && medicines.length === 0 && (
        <View style={styles.emptyStateCard}>
          <Image
            source={healthoraIcon}
            style={styles.emptyStateIcon}
            resizeMode="contain"
          />
          <Text style={styles.emptyStateTitle}>
            Search any medicine
          </Text>
          <Text style={styles.emptyStateSubtitle}>
            Enter a brand or generic medicine name above to view active ingredients, uses, warnings, and side effects.
          </Text>
        </View>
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
          Never start, stop, or change medication based only on Healthora.
        </Text>
      </View>

      <Text style={styles.footerText}>
        Healthora • Smarter Health. Better Care.
      </Text>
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
            {isWideScreen && (
              <Image
                source={healthoraLogo}
                style={styles.navLogo}
                resizeMode="contain"
              />
            )}

            <View style={styles.navTabsGroup}>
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
                  💬 AI Chat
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
                  💊 Medicines
                </Text>
              </TouchableOpacity>
            </View>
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
    backgroundColor: '#F5FAF8',
  },

  webOuterContainer: {
    backgroundColor: '#E9F3F0',
  },

  appShell: {
    flex: 1,
    width: '100%',
    backgroundColor: '#F5FAF8',
  },

  appShellWide: {
    maxWidth: 960,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#DCE9E5',
  },

  screen: {
    flex: 1,
  },

  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5EFEA',
  },

  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  headerIcon: {
    width: 34,
    height: 34,
  },

  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  logo: {
    fontSize: 22,
    fontWeight: '700',
    color: '#075E59',
  },

  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EBF8F1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 4,
  },

  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#55BD82',
  },

  onlineText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2E8B57',
  },

  subtitle: {
    fontSize: 12,
    color: '#5E7270',
    marginTop: 2,
  },

  clearButtonWrap: {
    backgroundColor: '#EFF7F5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },

  clearButton: {
    color: '#075E59',
    fontSize: 12,
    fontWeight: '600',
  },

  notice: {
    backgroundColor: '#EAF5F2',
    borderWidth: 1,
    borderColor: '#D6EBE5',
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 4,
    padding: 10,
    borderRadius: 12,
  },

  noticeText: {
    color: '#2B5B57',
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
    borderRadius: 18,
    marginBottom: 12,
  },

  botBubble: {
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E3EFEA',
    shadowColor: '#075E59',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },

  userBubble: {
    backgroundColor: '#075E59',
    alignSelf: 'flex-end',
    borderBottomRightRadius: 4,
  },

  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 5,
  },

  senderIcon: {
    width: 15,
    height: 15,
  },

  senderLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16A69A',
  },

  messageText: {
    fontSize: 15,
    color: '#172B2A',
    lineHeight: 22,
  },

  boldText: {
    fontWeight: '700',
    color: '#075E59',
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
    color: '#5E7270',
    fontSize: 13,
  },

  quickQuestionsBar: {
    backgroundColor: '#F5FAF8',
    borderTopWidth: 1,
    borderTopColor: '#E3EFEA',
    paddingVertical: 8,
  },

  quickQuestionsContent: {
    paddingHorizontal: 12,
    gap: 8,
  },

  quickChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C4E3DC',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },

  quickChipText: {
    color: '#075E59',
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
    borderTopColor: '#E3EFEA',
  },

  quickToggleButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECF7F4',
    borderWidth: 1,
    borderColor: '#C4E3DC',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },

  quickToggleButtonActive: {
    backgroundColor: '#16A69A',
    borderColor: '#16A69A',
  },

  quickToggleText: {
    color: '#075E59',
    fontSize: 17,
    fontWeight: 'bold',
  },

  quickToggleTextActive: {
    color: '#FFFFFF',
  },

  input: {
    flex: 1,
    backgroundColor: '#F5FAF8',
    borderWidth: 1,
    borderColor: '#DCEAE5',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 15,
    maxHeight: 100,
    color: '#172B2A',
  },

  sendButton: {
    width: 46,
    height: 46,
    backgroundColor: '#075E59',
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 9,
  },

  disabledButton: {
    opacity: 0.45,
  },

  sendText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: 'bold',
  },

  topNavigation: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E3EFEA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop:
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 10 : 10,
    paddingBottom: 10,
    gap: 12,
  },

  navLogo: {
    width: 132,
    height: 36,
  },

  navTabsGroup: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
  },

  topTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F0F7F5',
    alignItems: 'center',
    justifyContent: 'center',
  },

  activeTopTab: {
    backgroundColor: '#075E59',
  },

  topTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4F6764',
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
    marginTop: 8,
    marginBottom: 18,
  },

  medicineHeading: {
    fontSize: 23,
    fontWeight: '700',
    color: '#075E59',
  },

  medicineSubtitle: {
    fontSize: 14,
    color: '#5E7270',
    marginTop: 6,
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
    borderColor: '#D6E7E2',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    color: '#172B2A',
  },

  searchButton: {
    backgroundColor: '#075E59',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },

  searchButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  resultsHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#172B2A',
    marginBottom: 12,
  },

  medicineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#E3EFEA',
    shadowColor: '#075E59',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },

  selectedCard: {
    borderColor: '#16A69A',
    borderWidth: 1.5,
  },

  medicineName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#075E59',
  },

  genericName: {
    fontSize: 13,
    color: '#5E7270',
    marginTop: 5,
  },

  viewDetails: {
    color: '#16A69A',
    fontWeight: '600',
    fontSize: 13,
    marginTop: 12,
  },

  medicineDetails: {
    borderTopWidth: 1,
    borderTopColor: '#E3EFEA',
    marginTop: 14,
    paddingTop: 10,
  },

  detailSection: {
    marginBottom: 15,
  },

  detailTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#172B2A',
    marginBottom: 6,
  },

  detailText: {
    fontSize: 13,
    color: '#465B59',
    lineHeight: 21,
    marginBottom: 5,
  },

  sourceText: {
    fontSize: 11,
    color: '#5E7270',
    marginTop: 10,
  },

  medicineLoading: {
    alignItems: 'center',
    padding: 25,
    gap: 10,
  },

  emptyStateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3EFEA',
    marginBottom: 14,
  },

  emptyStateIcon: {
    width: 48,
    height: 48,
    marginBottom: 12,
  },

  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#075E59',
    marginBottom: 6,
  },

  emptyStateSubtitle: {
    fontSize: 13,
    color: '#5E7270',
    textAlign: 'center',
    lineHeight: 20,
  },

  errorText: {
    color: '#D92D20',
    textAlign: 'center',
    padding: 15,
  },

  medicineNotice: {
    backgroundColor: '#EAF5F2',
    borderWidth: 1,
    borderColor: '#D6EBE5',
    borderRadius: 12,
    padding: 13,
    marginTop: 12,
    marginBottom: 14,
  },

  footerText: {
    textAlign: 'center',
    fontSize: 12,
    color: '#6A807D',
    marginBottom: 24,
  },
});
