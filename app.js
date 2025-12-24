import React, { useState, useEffect, useRef } from 'react';
import '@/App.css';
import axios from 'axios';
import { MessageSquare, Plus, Trash2, Send, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

function App() {
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (activeConversation) {
      loadMessages(activeConversation.id);
    }
  }, [activeConversation]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadConversations = async () => {
    try {
      const response = await axios.get(`${API}/conversations`);
      setConversations(response.data);
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
  };

  const loadMessages = async (conversationId) => {
    try {
      const response = await axios.get(`${API}/conversations/${conversationId}/messages`);
      setMessages(response.data);
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  };

  const createNewConversation = async () => {
    try {
      const response = await axios.post(`${API}/conversations`, {
        title: 'New Chat'
      });
      await loadConversations();
      setActiveConversation(response.data);
      setMessages([]);
    } catch (error) {
      console.error('Error creating conversation:', error);
    }
  };

  const deleteConversation = async (conversationId, e) => {
    e.stopPropagation();
    try {
      await axios.delete(`${API}/conversations/${conversationId}`);
      if (activeConversation?.id === conversationId) {
        setActiveConversation(null);
        setMessages([]);
      }
      await loadConversations();
    } catch (error) {
      console.error('Error deleting conversation:', error);
    }
  };

  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;

    let currentConversation = activeConversation;
    
    // Create new conversation if none selected
    if (!currentConversation) {
      try {
        const response = await axios.post(`${API}/conversations`, {
          title: 'New Chat'
        });
        currentConversation = response.data;
        setActiveConversation(currentConversation);
        await loadConversations();
      } catch (error) {
        console.error('Error creating conversation:', error);
        return;
      }
    }

    const userMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: inputValue,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    // Add temporary assistant message with typing indicator
    const tempMessageId = 'temp-' + Date.now();
    setMessages(prev => [...prev, {
      id: tempMessageId,
      role: 'assistant',
      content: '',
      isTyping: true
    }]);

    try {
      const response = await fetch(
        `${API}/conversations/${currentConversation.id}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ content: userMessage.content }),
        }
      );

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content) {
                accumulatedContent += data.content;
                setMessages(prev => 
                  prev.map(msg => 
                    msg.id === tempMessageId 
                      ? { ...msg, content: accumulatedContent, isTyping: false }
                      : msg
                  )
                );
              }
            } catch (e) {
              console.error('Error parsing SSE data:', e);
            }
          }
        }
      }

      // Reload conversations to update title
      await loadConversations();
    } catch (error) {
      console.error('Error sending message:', error);
      setMessages(prev => prev.filter(msg => msg.id !== tempMessageId));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <aside 
        className={`${
          isSidebarOpen ? 'w-[280px]' : 'w-0'
        } hidden md:flex flex-col border-r border-border/40 bg-background/50 backdrop-blur-xl fixed h-full z-30 transition-all duration-300`}
        data-testid="sidebar"
      >
        <div className="p-4 border-b border-border/40">
          <Button
            onClick={createNewConversation}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-full font-medium transition-all shadow-[0_0_20px_-5px_rgba(99,102,241,0.4)]"
            data-testid="new-chat-btn"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Chat
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {conversations.map((conv) => (
            <div
              key={conv.id}
              onClick={() => setActiveConversation(conv)}
              className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer group ${
                activeConversation?.id === conv.id
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
              }`}
              data-testid={`conversation-${conv.id}`}
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <MessageSquare className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{conv.title}</span>
              </div>
              <button
                onClick={(e) => deleteConversation(conv.id, e)}
                className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:text-destructive"
                data-testid={`delete-conversation-${conv.id}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-border/40">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="w-4 h-4 text-accent" />
            <span className="font-mono">Croft AI</span>
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col h-full md:pl-[280px]">
        {/* Header */}
        <header className="border-b border-border/40 bg-background/50 backdrop-blur-xl p-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-heading font-bold tracking-tight">
              {activeConversation?.title || 'Croft'}
            </h1>
          </div>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto pb-32" data-testid="messages-container">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full px-4">
              <div className="relative w-full max-w-2xl">
                <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-accent/20 blur-3xl opacity-20 animate-pulse-glow"></div>
                <div className="relative text-center space-y-6">
                  <Sparkles className="w-16 h-16 mx-auto text-accent" />
                  <h2 className="font-heading font-extrabold text-4xl lg:text-5xl tracking-tight">
                    Welcome to Croft
                  </h2>
                  <p className="text-muted-foreground text-lg">
                    Your free AI assistant. Start a conversation to get started.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                  data-testid={`message-${message.role}`}
                >
                  {message.role === 'user' ? (
                    <div className="bg-secondary text-secondary-foreground rounded-2xl rounded-tr-sm px-5 py-3 max-w-[85%]">
                      {message.content}
                    </div>
                  ) : (
                    <div className="bg-transparent text-foreground px-0 py-3 max-w-full">
                      {message.isTyping ? (
                        <div className="typing-indicator">
                          <span></span>
                          <span></span>
                          <span></span>
                        </div>
                      ) : (
                        <div className="prose prose-invert prose-p:leading-relaxed prose-pre:bg-secondary/50 prose-pre:border prose-pre:border-border/50 max-w-none">
                          <ReactMarkdown
                            components={{
                              code({ node, inline, className, children, ...props }) {
                                const match = /language-(\w+)/.exec(className || '');
                                return !inline && match ? (
                                  <SyntaxHighlighter
                                    style={vscDarkPlus}
                                    language={match[1]}
                                    PreTag="div"
                                    {...props}
                                  >
                                    {String(children).replace(/\n$/, '')}
                                  </SyntaxHighlighter>
                                ) : (
                                  <code className={className} {...props}>
                                    {children}
                                  </code>
                                );
                              },
                            }}
                          >
                            {message.content}
                          </ReactMarkdown>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="fixed bottom-0 w-full md:w-[calc(100%-280px)] bg-gradient-to-t from-background via-background to-transparent pb-8 pt-12 px-4">
          <div className="max-w-4xl mx-auto">
            <div className="relative">
              <Textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Message Croft..."
                className="bg-secondary/50 border-border/50 focus-visible:ring-1 focus-visible:ring-primary/50 rounded-2xl min-h-[50px] px-4 py-3 pr-12 shadow-inner backdrop-blur-sm text-base resize-none"
                disabled={isLoading}
                rows={1}
                data-testid="message-input"
              />
              <Button
                onClick={sendMessage}
                disabled={!inputValue.trim() || isLoading}
                className="absolute right-2 bottom-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-full w-10 h-10 p-0 shadow-[0_0_20px_-5px_rgba(99,102,241,0.4)]"
                data-testid="send-message-btn"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;