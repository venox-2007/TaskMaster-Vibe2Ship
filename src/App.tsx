import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, 
  Send, 
  Plus, 
  Trash2, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Play, 
  Pause, 
  RotateCcw, 
  Flame, 
  Zap, 
  HelpCircle, 
  BookOpen, 
  Volume2, 
  RefreshCw, 
  CheckSquare, 
  Target, 
  User, 
  ChevronRight,
  ShieldAlert,
  ArrowRight
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Task, Message, AnalysisResult, PriorityItem, ScheduleItem, BlockerItem } from "./types";

export default function App() {
  // Initial empty tasks
  const [tasks, setTasks] = useState<Task[]>([]);

  // Tasks entry state for manual form
  const [newTaskName, setNewTaskName] = useState("");
  const [newTaskDeadline, setNewTaskDeadline] = useState("");
  const [newTaskUrgency, setNewTaskUrgency] = useState<"low" | "medium" | "high">("medium");
  const [newTaskImpact, setNewTaskImpact] = useState<"low" | "medium" | "high">("medium");

  // Chat conversation state
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "What's on your plate? List your tasks and deadlines.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputMessage, setInputMessage] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);

  // Core structured coaching analysis result
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Focus Timer States
  const [timerBlock, setTimerBlock] = useState<ScheduleItem | null>(null);
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(0);
  const [timerTotalSeconds, setTimerTotalSeconds] = useState<number>(0);
  const [timerIsRunning, setTimerIsRunning] = useState<boolean>(false);
  const [focusStreak, setFocusStreak] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Active Interactive Steps Statuses
  const [checkedSteps, setCheckedSteps] = useState<{ [key: string]: boolean }>({});
  const [completedPriorities, setCompletedPriorities] = useState<{ [key: string]: boolean }>({});
  const [completedSchedule, setCompletedSchedule] = useState<{ [key: string]: boolean }>({});

  // Active interaction Tab (Chat vs Quick Form Builder)
  const [leftTab, setLeftTab] = useState<"chat" | "builder">("chat");

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Smart text response parser to sync chat with visual board
  const tryParseChatToVisualBoard = (text: string) => {
    try {
      if (!text.includes("PRIORITY ORDER") && !text.includes("TIME SCHEDULE")) {
        return;
      }

      // Extract sections
      const priorityOrder: PriorityItem[] = [];
      const timeSchedule: ScheduleItem[] = [];
      const actionSteps: string[] = [];
      const keyAdvice: string[] = [];
      const blockers: BlockerItem[] = [];

      const lines = text.split("\n");
      let currentSection = "";

      lines.forEach(line => {
        const trimmed = line.trim();
        if (!trimmed) return;

        // Section detectors
        if (trimmed.includes("PRIORITY ORDER")) {
          currentSection = "priority";
          return;
        } else if (trimmed.includes("TIME SCHEDULE")) {
          currentSection = "schedule";
          return;
        } else if (trimmed.includes("ACTION STEPS")) {
          currentSection = "steps";
          return;
        } else if (trimmed.includes("KEY ADVICE") || trimmed.includes("KEY INSIGHT")) {
          currentSection = "advice";
          return;
        }

        // Parse content based on active section
        if (currentSection === "priority") {
          // Clean list markers if any
          const cleaned = trimmed.replace(/^[•\-\*\s]+/, "").trim();
          const match = cleaned.match(/^(\d+)\.\s*(.*?)\s*[\-\–\—:]\s*Why:\s*(.*)/i);
          if (match) {
            priorityOrder.push({ taskName: match[2].trim(), why: match[3].trim() });
          } else {
            // Fallback for basic bullet list
            const altMatch = cleaned.match(/^(\d+\.|\-|•|\*)\s*(.*)/);
            if (altMatch && priorityOrder.length < 5) {
              const content = altMatch[2].trim();
              const parts = content.split(/[\-\–\—:]\s*Why:/i);
              priorityOrder.push({
                taskName: parts[0].trim(),
                why: parts[1] ? parts[1].trim() : "Prioritized for efficiency"
              });
            }
          }
        } else if (currentSection === "schedule") {
          // Clean list markers if any (e.g., "1. ", "- ", "• ", "* ")
          const cleaned = trimmed.replace(/^[•\-\*\s]+/, "").replace(/^\d+[\.\)]\s+/, "").trim();
          
          // Match standard format: [Time]: Task Name (duration)
          const match = cleaned.match(/^\[(.*?)\]:\s*(.*?)\s*\((.*?)\)/);
          if (match) {
            timeSchedule.push({ 
              timeBlock: match[1].trim(), 
              taskName: match[2].trim(), 
              duration: match[3].trim() 
            });
          } else {
            // Try [Time] Task Name (duration) - without colon
            const matchNoColon = cleaned.match(/^\[(.*?)\]\s*(.*?)\s*\((.*?)\)/);
            if (matchNoColon) {
              timeSchedule.push({
                timeBlock: matchNoColon[1].trim(),
                taskName: matchNoColon[2].trim(),
                duration: matchNoColon[3].trim()
              });
            } else {
              // Alternative layout: Time block - Task (duration)
              const altMatch = cleaned.match(/^([0-9: \-apmAPM]+)\s*-\s*(.*?)\s*\((.*?)\)/i);
              if (altMatch) {
                timeSchedule.push({ 
                  timeBlock: altMatch[1].trim(), 
                  taskName: altMatch[2].trim(), 
                  duration: altMatch[3].trim() 
                });
              } else {
                // Try to handle Time block: Task (duration)
                const colonMatch = cleaned.match(/^([0-9:apmAPM\s\-]+):\s*(.*?)\s*\((.*?)\)/i);
                if (colonMatch) {
                  timeSchedule.push({
                    timeBlock: colonMatch[1].trim(),
                    taskName: colonMatch[2].trim(),
                    duration: colonMatch[3].trim()
                  });
                }
              }
            }
          }
        } else if (currentSection === "steps") {
          // Format: → Step 1
          const stepText = trimmed.replace(/^[→\-\*•\d.\s]+/, "").trim();
          if (stepText && actionSteps.length < 5) {
            actionSteps.push(stepText);
          }
        } else if (currentSection === "advice") {
          const adviceText = trimmed.replace(/^[→•\-\*\d.\s]+/, "").trim();
          if (adviceText) {
            keyAdvice.push(adviceText);
          }
        }
      });

      // Assemble fallback blockers if none found in chat text
      const defaultBlockers: BlockerItem[] = [
        { blocker: "Digital Distractions & Notifications", solution: "Enable Do Not Disturb and block social tabs for 45 minutes." },
        { blocker: "Decision Fatigue or Low Energy", solution: "Start with micro-tasks. Accomplish a 2-minute task to build immediate momentum." }
      ];

      if (priorityOrder.length > 0 || timeSchedule.length > 0) {
        setAnalysis({
          coachingMessage: text.split("🎯")[0] || "I've structured a custom sprint for you. Let's take it step-by-step!",
          priorityOrder: priorityOrder,
          timeSchedule: timeSchedule,
          actionSteps: actionSteps.length > 0 ? actionSteps : ["Launch first task", "Work for 25 mins", "Take 5 min break"],
          keyAdvice: keyAdvice.length > 0 ? keyAdvice : ["Stay mono-focused. Close tabs not related to current step."],
          blockers: defaultBlockers
        });

        // Initialize checkboxes
        setCheckedSteps({});
        setCompletedPriorities({});
        setCompletedSchedule({});
      }
    } catch (e) {
      console.error("Error auto-parsing text to board", e);
    }
  };

  // Add Task manually in Builder Tab
  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskName.trim()) return;

    const task: Task = {
      id: Date.now().toString(),
      name: newTaskName.trim(),
      deadline: newTaskDeadline.trim() || undefined,
      urgency: newTaskUrgency,
      impact: newTaskImpact,
      completed: false
    };

    setTasks([...tasks, task]);
    setNewTaskName("");
    setNewTaskDeadline("");
    setNewTaskUrgency("medium");
    setNewTaskImpact("medium");
  };

  // Delete Task from list
  const handleDeleteTask = (id: string) => {
    setTasks(tasks.filter(t => t.id !== id));
  };

  // Call structured analysis endpoint
  const handleAnalyzeTasks = async () => {
    if (tasks.length === 0) {
      setApiError("Please add at least one task to analyze.");
      return;
    }

    setIsAnalyzing(true);
    setApiError(null);

    try {
      const currentHour = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const response = await fetch("/api/coach/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks, currentHour })
      });

      if (!response.ok) {
        let errorMessage = "Failed to analyze tasks. Please try again.";
        try {
          const errorData = await response.json();
          if (errorData && errorData.error) {
            errorMessage = errorData.error;
          }
        } catch (_) {}
        throw new Error(errorMessage);
      }

      const data: AnalysisResult = await response.json();
      setAnalysis(data);

      // Reset interactive state for the new workspace
      setCheckedSteps({});
      setCompletedPriorities({});
      setCompletedSchedule({});
      
      // Stop focus timer if running
      stopTimer();
      setTimerBlock(null);

      // Scroll left column to chat, and append coaching response as message
      const coachMessage: Message = {
        id: `analysis-${Date.now()}`,
        role: "assistant",
        content: `I've prepared your visual coaching workspace! Here is the prioritized plan:\n\n${data.coachingMessage}\n\nCheck the **Dashboard** on the right to start your focus blocks and check off your action steps.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, coachMessage]);
    } catch (err: any) {
      console.warn("Analysis error:", err);
      setApiError(err.message || "Something went wrong during analysis.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Send a general chat message to coach
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: inputMessage.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputMessage("");
    setIsChatLoading(true);
    setApiError(null);

    try {
      const updatedMessages = [...messages, userMsg];
      
      const response = await fetch("/api/coach/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMessages })
      });

      if (!response.ok) {
        let errorMessage = "Failed to connect to TaskMaster.";
        try {
          const errorData = await response.json();
          if (errorData && errorData.error) {
            errorMessage = errorData.error;
          }
        } catch (_) {}
        throw new Error(errorMessage);
      }

      const data = await response.json();
      const assistantMsg: Message = {
        id: `coach-${Date.now()}`,
        role: "assistant",
        content: data.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, assistantMsg]);
      
      // Auto-parse if the assistant reply matches the coach priority/schedule structure
      tryParseChatToVisualBoard(data.content);

    } catch (err: any) {
      console.warn("Chat error:", err);
      setApiError(err.message || "TaskMaster is momentarily offline. Check your internet or API credentials.");
    } finally {
      setIsChatLoading(false);
    }
  };

  // Helper: start Focus Timer for a time block
  const startFocusBlockTimer = (block: ScheduleItem) => {
    // Parse duration string like "1h 30m" or "45m"
    let totalMinutes = 25; // Default Pomodoro
    const durationStr = block.duration.toLowerCase();
    
    const hMatch = durationStr.match(/(\d+)\s*h/);
    const mMatch = durationStr.match(/(\d+)\s*m/);

    let parsedMinutes = 0;
    if (hMatch) parsedMinutes += parseInt(hMatch[1]) * 60;
    if (mMatch) parsedMinutes += parseInt(mMatch[1]);

    if (parsedMinutes > 0) {
      totalMinutes = parsedMinutes;
    }

    // Caps at reasonable focus time for demo (e.g. 60m)
    const activeSeconds = Math.min(totalMinutes * 60, 3600); 

    setTimerBlock(block);
    setTimerTotalSeconds(activeSeconds);
    setTimerSecondsLeft(activeSeconds);
    setTimerIsRunning(true);
  };

  // Timer Tick Side-Effect
  useEffect(() => {
    if (timerIsRunning && timerSecondsLeft > 0) {
      timerRef.current = setTimeout(() => {
        setTimerSecondsLeft(prev => prev - 1);
      }, 1000);
    } else if (timerIsRunning && timerSecondsLeft === 0) {
      // Finished focus block!
      setTimerIsRunning(false);
      setFocusStreak(prev => prev + 1);
      
      if (timerBlock) {
        // Automatically check off that block in the schedule
        setCompletedSchedule(prev => ({ ...prev, [timerBlock.timeBlock]: true }));
      }
      
      // Play mock alert (visual alert)
      alert(`🎉 Phenomenal focus! You finished the block: "${timerBlock?.taskName}". Take a well-earned 5-minute break!`);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [timerIsRunning, timerSecondsLeft]);

  const stopTimer = () => {
    setTimerIsRunning(false);
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const resumeTimer = () => {
    if (timerSecondsLeft > 0) {
      setTimerIsRunning(true);
    }
  };

  const resetTimer = () => {
    stopTimer();
    setTimerSecondsLeft(timerTotalSeconds);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };



  return (
    <div className="min-h-screen bg-[#F9F9F7] text-[#1A1A1A] font-sans antialiased p-4 md:p-8 flex flex-col justify-between selection:bg-black selection:text-[#F9F9F7]">
      
      {/* Heavy Board Border Frame Wrapper */}
      <div className="w-full max-w-7xl mx-auto bg-[#F9F9F7] border-8 border-black shadow-[12px_12px_0px_0px_rgba(0,0,0,1)] flex flex-col min-h-[90vh]">
        
        {/* Header - Bold Swiss Typography */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end p-6 md:p-8 border-b-4 border-black bg-white gap-6">
          <div>
            <h1 className="text-5xl md:text-8xl font-black tracking-tighter leading-none uppercase text-black font-display">
              TaskMaster
            </h1>
            <p className="text-xs md:text-base font-bold uppercase tracking-widest text-[#1A1A1A]/70 mt-2 font-mono">
              ★ STRATEGIC PRODUCTIVITY COACHING ★
            </p>
          </div>
          
          <div className="text-left md:text-right flex flex-col items-start md:items-end gap-1.5 shrink-0">
            <div className="bg-black text-[#F9F9F7] px-4 py-1.5 text-xs font-black uppercase tracking-widest inline-block border-2 border-black">
              ACTIVE
            </div>
            <p className="text-xs font-mono text-black font-bold">
              READY FOR INPUT
            </p>
            {focusStreak > 0 && (
              <div className="flex items-center space-x-1.5 px-3 py-1 bg-[#EEEEEC] border-2 border-black text-black text-xs font-mono font-bold mt-1">
                <Flame className="w-3.5 h-3.5 fill-black" />
                <span>FOCUS STREAK: {focusStreak}</span>
              </div>
            )}
          </div>
        </header>

        {/* Main Workspace Layout */}
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 min-h-[600px]">
          
          {/* Left Panel: Chat / Input Area */}
          <section className="lg:col-span-5 border-r-0 lg:border-r-4 border-black flex flex-col bg-white min-h-[500px]">
            
            {/* Swiss Custom Tab Bar with bold borders */}
            <div className="flex border-b-4 border-black bg-[#EEEEEC]">
              <button
                onClick={() => setLeftTab("chat")}
                className={`flex-1 py-4 px-6 font-display font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 border-r-2 border-black ${
                  leftTab === "chat" 
                    ? "bg-white text-black underline decoration-4 underline-offset-4 font-black" 
                    : "text-slate-500 hover:text-black hover:bg-white/50"
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                01. CHAT
              </button>
              <button
                onClick={() => setLeftTab("builder")}
                className={`flex-1 py-4 px-6 font-display font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                  leftTab === "builder" 
                    ? "bg-white text-black underline decoration-4 underline-offset-4 font-black" 
                    : "text-slate-500 hover:text-black hover:bg-white/50"
                }`}
              >
                <CheckSquare className="w-4 h-4 shrink-0" />
                02. TASKS ({tasks.length})
              </button>
            </div>

            {/* Chat Thread Tab content */}
            {leftTab === "chat" && (
              <div className="flex-1 flex flex-col justify-between h-[500px] lg:h-[650px]">
                
                {/* Chat Message Box */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[#F9F9F7]">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div className="flex gap-3 max-w-[85%]">
                        {msg.role === "assistant" && (
                          <div className="w-9 h-9 border-2 border-black bg-black flex items-center justify-center shrink-0 self-start text-[#F9F9F7]">
                            <Zap className="w-4 h-4" />
                          </div>
                        )}
                        
                        <div className={`p-4 border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] ${
                          msg.role === "user"
                            ? "bg-[#EEEEEC] text-black font-semibold"
                            : "bg-white text-[#1A1A1A]"
                        }`}>
                          <div className="whitespace-pre-line text-sm leading-relaxed font-sans font-medium">
                            {msg.content}
                          </div>
                          <div className="mt-2 flex justify-end">
                            <span className="text-[9px] font-mono font-bold opacity-60">
                              {msg.timestamp}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  {isChatLoading && (
                    <div className="flex justify-start">
                      <div className="flex gap-3 max-w-[85%]">
                        <div className="w-9 h-9 border-2 border-black bg-black text-[#F9F9F7] flex items-center justify-center animate-spin">
                          <RefreshCw className="w-4 h-4" />
                        </div>
                        <div className="bg-white border-2 border-black p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                          <div className="flex space-x-1.5 items-center justify-center py-1 px-2">
                            <div className="w-2.5 h-2.5 bg-black rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
                            <div className="w-2.5 h-2.5 bg-black rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
                            <div className="w-2.5 h-2.5 bg-black rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Swiss Style Form Input */}
                <form onSubmit={handleSendChatMessage} className="p-4 bg-white border-t-4 border-black flex items-center gap-2">
                  <input
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder="Enter tasks & deadlines (e.g. Code auth tomorrow, Gym tonight)..."
                    disabled={isChatLoading}
                    className="flex-1 bg-white border-2 border-black p-3 text-sm font-semibold focus:outline-none focus:bg-[#EEEEEC] placeholder-gray-500 text-black disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={isChatLoading || !inputMessage.trim()}
                    className="bg-black hover:bg-gray-900 active:translate-x-1 active:translate-y-1 transition-all text-white p-4.5 border-2 border-black flex items-center justify-center font-black"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

              </div>
            )}

            {/* Task Pool Builder Tab Content */}
            {leftTab === "builder" && (
              <div className="flex-1 p-6 flex flex-col h-[500px] lg:h-[650px] overflow-y-auto bg-[#F9F9F7]">
                <h3 className="text-xl font-display font-black uppercase text-black mb-1 tracking-tight flex items-center gap-2">
                  <Target className="w-5 h-5 text-orange-600 shrink-0" />
                  Task Workspace
                </h3>
                <p className="text-xs text-slate-700 mb-6 leading-relaxed">
                  Populate your daily task vault. Once tasks are listed, fire up the <strong className="font-bold underline">Analyze with Coach</strong> processor to generate your interactive roadmap.
                </p>

                {/* Heavy Bold Task Form */}
                <form onSubmit={handleAddTask} className="space-y-4 mb-6 p-5 bg-white border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-mono tracking-widest text-[#1A1A1A] font-black uppercase mb-1">Task Title *</label>
                      <input
                        type="text"
                        value={newTaskName}
                        onChange={(e) => setNewTaskName(e.target.value)}
                        placeholder="e.g. Aggregate metrics from analytics"
                        className="w-full bg-white border-2 border-black p-2.5 text-sm font-semibold focus:outline-none placeholder-gray-400 text-black"
                        required
                      />
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-mono tracking-widest text-[#1A1A1A] font-black uppercase mb-1">Deadline / ETA</label>
                        <input
                          type="text"
                          value={newTaskDeadline}
                          onChange={(e) => setNewTaskDeadline(e.target.value)}
                          placeholder="e.g. Today 5 PM"
                          className="w-full bg-white border-2 border-black p-2 text-xs font-semibold focus:outline-none placeholder-gray-400 text-black"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-mono tracking-widest text-[#1A1A1A] font-black uppercase mb-1">Urgency</label>
                          <select
                            value={newTaskUrgency}
                            onChange={(e) => setNewTaskUrgency(e.target.value as any)}
                            className="w-full bg-white border-2 border-black p-1.5 text-xs font-bold focus:outline-none text-black"
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-mono tracking-widest text-[#1A1A1A] font-black uppercase mb-1">Impact</label>
                          <select
                            value={newTaskImpact}
                            onChange={(e) => setNewTaskImpact(e.target.value as any)}
                            className="w-full bg-white border-2 border-black p-1.5 text-xs font-bold focus:outline-none text-black"
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-black hover:bg-neutral-800 text-white border-2 border-black py-2.5 px-4 text-xs font-black tracking-widest uppercase transition-all flex items-center justify-center gap-1.5 active:translate-x-0.5 active:translate-y-0.5"
                  >
                    <Plus className="w-4 h-4 font-black" />
                    ADD TO DECK
                  </button>
                </form>

                {/* Current Tasks Deck */}
                <div className="flex-1 space-y-3 mb-6">
                  <div className="flex justify-between items-center px-1">
                    <span className="text-xs font-mono text-black uppercase font-black tracking-wider">WORKSPACE POOL ({tasks.length})</span>
                    {tasks.length === 0 && (
                      <span className="text-[11px] text-slate-500 font-mono uppercase tracking-wider">
                        Empty
                      </span>
                    )}
                  </div>

                  {tasks.length === 0 ? (
                    <div className="border-4 border-dashed border-black bg-white p-8 text-center text-gray-500 text-sm font-semibold">
                      Your workspace is empty. Use the workspace planner above to input active targets.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[250px] overflow-y-auto pr-1">
                      {tasks.map((task) => (
                        <div 
                          key={task.id} 
                          className="flex items-center justify-between p-4 bg-white border-2 border-black hover:bg-[#EEEEEC] transition-all"
                        >
                          <div className="flex flex-col min-w-0 pr-3">
                            <span className="text-sm font-black uppercase text-black tracking-tight truncate">{task.name}</span>
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                              {task.deadline && (
                                <span className="text-[10px] font-mono font-bold text-black bg-[#EEEEEC] px-2 py-0.5 border border-black">
                                  📅 {task.deadline}
                                </span>
                              )}
                              <span className={`text-[9px] font-mono uppercase px-2 py-0.5 border border-black font-black ${
                                task.urgency === "high" ? "bg-orange-500 text-black" :
                                task.urgency === "medium" ? "bg-amber-400 text-black" :
                                "bg-white text-gray-400"
                              }`}>
                                U: {task.urgency}
                              </span>
                              <span className={`text-[9px] font-mono uppercase px-2 py-0.5 border border-black font-black ${
                                task.impact === "high" ? "bg-blue-600 text-white" :
                                task.impact === "medium" ? "bg-cyan-400 text-black" :
                                "bg-white text-gray-400"
                              }`}>
                                I: {task.impact}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteTask(task.id)}
                            className="text-gray-500 hover:text-white hover:bg-black p-2 border-2 border-transparent hover:border-black transition-all shrink-0"
                            title="Delete task"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Big Coach Call-To-Action Processor */}
                <button
                  onClick={handleAnalyzeTasks}
                  disabled={isAnalyzing || tasks.length === 0}
                  className="w-full bg-orange-600 hover:bg-orange-500 disabled:bg-neutral-400 border-4 border-black text-white font-black uppercase tracking-widest py-4 px-6 flex items-center justify-center gap-2 text-xs shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all cursor-pointer"
                >
                  {isAnalyzing ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      GENERATING ROADMAP WORKSPACE...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      ANALYZE & PRIORITIZE
                    </>
                  )}
                </button>

              </div>
            )}

            {apiError && (
              <div className="p-4 bg-rose-500 border-t-4 border-black text-white text-xs font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

          </section>

          {/* Right Panel: High Contrast Swiss Dashboard Panel */}
          <section className="lg:col-span-7 flex flex-col bg-[#EEEEEC] min-h-[500px]">
            
            {/* Active focus banner - top level when timer is active */}
            <AnimatePresence>
              {timerBlock && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-amber-400 border-b-4 border-black text-black p-6 relative overflow-hidden"
                >
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
                    <div className="flex items-center space-x-4">
                      <div className="w-12 h-12 bg-black flex items-center justify-center shrink-0 border-2 border-black text-white">
                        <Clock className="w-6 h-6 animate-pulse" />
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-widest font-black text-black">Active Focus Session</span>
                        <h4 className="text-xl font-black uppercase tracking-tight text-black font-display">{timerBlock.taskName}</h4>
                        <p className="text-xs text-black/70 font-mono font-bold">TOTAL TIME EXPECTED: {timerBlock.duration}</p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-4 w-full md:w-auto justify-between md:justify-end">
                      {/* Digital countdown style dial */}
                      <div className="text-4xl font-black font-mono text-black bg-white border-2 border-black px-4 py-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                        {formatTime(timerSecondsLeft)}
                      </div>

                      <div className="flex items-center space-x-1.5">
                        {timerIsRunning ? (
                          <button
                            onClick={stopTimer}
                            className="bg-black text-white hover:bg-neutral-800 p-2.5 border-2 border-black hover:shadow-none transition-all active:translate-x-0.5"
                            title="Pause focus session"
                          >
                            <Pause className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            onClick={resumeTimer}
                            className="bg-white text-black hover:bg-[#EEEEEC] p-2.5 border-2 border-black transition-all active:translate-x-0.5"
                            title="Resume session"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                        )}
                        
                        <button
                          onClick={resetTimer}
                          className="bg-white text-black hover:bg-[#EEEEEC] p-2.5 border-2 border-black transition-all"
                          title="Reset focus session"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setTimerBlock(null)}
                          className="text-xs font-mono font-black text-black uppercase hover:underline ml-2"
                        >
                          [Hide]
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Heavy dark gauge gauge */}
                  <div className="mt-4 w-full h-3 bg-white border-2 border-black overflow-hidden rounded-none">
                    <div 
                      className="h-full bg-black transition-all duration-1000" 
                      style={{ width: `${((timerTotalSeconds - timerSecondsLeft) / timerTotalSeconds) * 100}%` }}
                    ></div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Structured Content Dashboard */}
            <div className="p-6 md:p-8 flex-1 flex flex-col justify-between overflow-y-auto">
              
              {analysis ? (
                <div className="space-y-8">
                  
                  {/* Strategic Intro coaching card */}
                  <div className="p-5 bg-white border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] relative overflow-hidden">
                    <span className="text-[10px] font-mono text-orange-600 uppercase tracking-widest font-black">★ Coach Tactical Briefing</span>
                    <p className="text-sm font-medium text-black leading-relaxed mt-2 italic">
                      "{analysis.coachingMessage}"
                    </p>
                  </div>

                  {/* Grid split prioritizing Swiss aesthetics */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    
                    {/* Panel A: Priority Order */}
                    <div className="space-y-4">
                      <h2 className="text-xs font-black uppercase tracking-[0.2em] text-orange-600 font-display">🎯 PRIORITY ORDER</h2>
                      
                      <div className="space-y-4">
                        {analysis.priorityOrder.map((item, index) => {
                          const isDone = completedPriorities[item.taskName];
                          return (
                            <div 
                              key={index}
                              className={`group border-b-2 border-black pb-4 transition-all ${
                                isDone ? "opacity-30" : "opacity-100"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                {/* Large bold numbering */}
                                <button
                                  onClick={() => setCompletedPriorities(prev => ({ ...prev, [item.taskName]: !isDone }))}
                                  className={`text-3xl md:text-4xl font-black block leading-none hover:text-orange-600 transition-colors ${
                                    isDone ? "line-through text-neutral-400" : "text-black"
                                  }`}
                                >
                                  0{index + 1}.
                                </button>
                                
                                <div className="min-w-0 flex-1">
                                  <span 
                                    onClick={() => setCompletedPriorities(prev => ({ ...prev, [item.taskName]: !isDone }))}
                                    className={`text-base font-black uppercase tracking-tight block leading-tight cursor-pointer hover:underline ${
                                      isDone ? "line-through text-neutral-400" : "text-black"
                                    }`}
                                  >
                                    {item.taskName}
                                  </span>
                                  <p className="text-xs leading-tight text-neutral-700 italic mt-1">
                                    <strong className="font-bold">Why:</strong> {item.why}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Panel B: Time Schedule */}
                    <div className="space-y-4">
                      <h2 className="text-xs font-black uppercase tracking-[0.2em] text-blue-600 font-display">⏰ TIME SCHEDULE</h2>
                      
                      <div className="space-y-4">
                        {analysis.timeSchedule.map((item, index) => {
                          const isDone = completedSchedule[item.timeBlock];
                          const isActiveTimer = timerBlock?.timeBlock === item.timeBlock;

                          return (
                            <div 
                              key={index}
                              className={`flex items-start pl-4 py-2 border-l-4 transition-all ${
                                isDone 
                                  ? "border-gray-300 opacity-40" 
                                  : isActiveTimer 
                                    ? "border-amber-500 bg-white/60" 
                                    : "border-black"
                              }`}
                            >
                              <button
                                onClick={() => setCompletedSchedule(prev => ({ ...prev, [item.timeBlock]: !isDone }))}
                                className="font-mono text-xs md:text-sm font-black w-20 flex-shrink-0 text-left text-black hover:underline"
                              >
                                {item.timeBlock}
                              </button>
                              
                              <div className="flex-1 min-w-0 pr-2">
                                <p className={`font-black uppercase text-sm leading-tight truncate ${isDone ? "line-through text-neutral-400" : "text-black"}`}>
                                  {item.taskName}
                                </p>
                                <span className="text-[10px] font-mono tracking-wider font-bold opacity-70">
                                  {item.duration.toUpperCase()} / FOCUS SPRINT
                                </span>
                              </div>

                              {!isDone && !isActiveTimer && (
                                <button
                                  onClick={() => startFocusBlockTimer(item)}
                                  className="p-1.5 bg-black hover:bg-neutral-800 text-white border border-black flex items-center justify-center shrink-0 self-center"
                                  title="Start timer for block"
                                >
                                  <Play className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                  </div>

                  {/* Grid split lower level: action steps + blockers */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-t-2 border-black pt-6">
                    
                    {/* Action steps */}
                    <div className="space-y-4">
                      <h2 className="text-xs font-black uppercase tracking-[0.2em] text-green-600 font-display">✅ TOP TASK ACTION STEPS</h2>
                      
                      <div className="bg-white border-2 border-black p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] space-y-4">
                        {analysis.actionSteps.map((step, index) => {
                          const stepKey = `step-${index}`;
                          const isStepDone = checkedSteps[stepKey];
                          return (
                            <button
                              key={index}
                              onClick={() => setCheckedSteps(prev => ({ ...prev, [stepKey]: !isStepDone }))}
                              className="w-full flex items-start text-left text-black transition-all group"
                            >
                              <span className={`font-black mr-3 text-xl leading-none ${isStepDone ? "text-neutral-300" : "text-black"}`}>
                                {isStepDone ? "✓" : "→"}
                              </span>
                              <span className={`text-sm leading-snug font-bold ${isStepDone ? "line-through text-neutral-400" : "text-black"}`}>
                                {step}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Blocker block */}
                    <div className="space-y-4">
                      <h2 className="text-xs font-black uppercase tracking-[0.2em] text-purple-600 font-display">⚡ COACH BLOCKER SOLVER</h2>
                      
                      <div className="space-y-3.5">
                        {analysis.blockers.map((item, index) => (
                          <div key={index} className="p-3.5 bg-white border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                            <span className="font-mono text-[10px] font-black uppercase text-orange-600 block">⚠️ BLOCKER DETECTED:</span>
                            <span className="text-xs font-black text-black uppercase mt-0.5 block">{item.blocker}</span>
                            <span className="text-xs text-neutral-700 leading-relaxed mt-1 block">
                              <strong className="text-black font-black uppercase text-[10px] font-mono">SOLUTION:</strong> {item.solution}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>

                  {/* Golden coaching golden rules - heavy solid block */}
                  <div className="bg-black text-white p-6 border-4 border-black shadow-[6px_6px_0px_0px_rgba(234,88,12,1)]">
                    <h2 className="text-xs font-bold uppercase tracking-[0.2em] mb-4 text-orange-400 font-mono">💡 KEY COACH ADVICE</h2>
                    <ul className="space-y-3">
                      {analysis.keyAdvice.map((advice, i) => (
                        <li key={i} className="text-sm leading-relaxed font-semibold flex items-start">
                          <span className="text-orange-400 font-black mr-2 text-base shrink-0">{i + 1}.</span>
                          <span>{advice}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                </div>
              ) : (
                // Clean off-white placeholder exactly matching the swiss layout
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border-4 border-dashed border-black bg-white">
                  <div className="w-16 h-16 border-2 border-black bg-black text-white flex items-center justify-center mb-4">
                    <Target className="w-8 h-8" />
                  </div>
                  <h3 className="text-2xl font-black uppercase tracking-tight text-black font-display">NO SPRINT PLAN</h3>
                  <p className="text-sm text-neutral-600 max-w-sm mt-2 leading-relaxed">
                    Provide your list of targets inside the <strong className="font-bold underline uppercase">TASKS</strong> tab, then request coach advice to compile your roadmap board.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3 justify-center">
                    <button 
                      onClick={() => setLeftTab("builder")}
                      className="px-4 py-2 bg-[#EEEEEC] hover:bg-white border-2 border-black text-xs font-black uppercase tracking-wider transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
                    >
                      Tasks Deck ({tasks.length})
                    </button>
                  </div>
                </div>
              )}

            </div>

          </section>

        </main>

        {/* Brutalist status footer */}
        <footer className="h-16 bg-black text-white flex items-center justify-between px-6 md:px-8 border-t-4 border-black font-mono text-xs tracking-wider">
          <div className="flex-1 flex items-center truncate">
            <span className="text-orange-500 font-bold animate-pulse mr-2 underline shrink-0">$</span>
            <span className="truncate">What's on your plate? List your tasks and deadlines inside the coach window...</span>
          </div>
          <div className="hidden md:block shrink-0 opacity-80 pl-4">
            TASKMASTER
          </div>
        </footer>

      </div>
    </div>
  );
}
