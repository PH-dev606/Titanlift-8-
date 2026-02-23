import React, { useState, useEffect, useMemo, useRef } from 'react';
import { HashRouter as Router, Routes, Route, Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { 
  Dumbbell, 
  History as HistoryIcon, 
  TrendingUp, 
  LayoutDashboard, 
  Plus,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Trash2,
  Timer,
  Play,
  Pause,
  RotateCcw,
  ArrowRight,
  Trophy,
  ArrowLeft,
  Edit2,
  Check,
  X,
  PlusCircle,
  PlusSquare,
  Settings2,
  Home as HomeIcon,
  Calculator,
  Clock,
  NotebookPen,
  CalendarDays,
  Heart,
  Sparkles,
  Loader2,
  Lightbulb,
  MessageSquareQuote,
  Save,
  Cloud,
  Camera,
  Scan as ScanIcon,
  Image as ImageIcon,
  FileSearch,
  User,
  Upload,
  Download,
  Share2,
  BarChart3,
  LineChart,
  Calendar,
  Database,
  ShieldCheck,
  Zap,
  Repeat
} from 'lucide-react';
import { WorkoutSession, PersonalRecord, ActiveExercise, WorkoutSet, WorkoutTemplate, Exercise } from './types';
import { EXERCISES as DEFAULT_EXERCISES, WORKOUT_TEMPLATES as DEFAULT_TEMPLATES } from './constants';
import { getMotivationalQuote, getExerciseTip, AiTipResponse, scanWorkoutFromImage } from './services/geminiService';
import * as db from './services/db';

// --- Feedback Helpers ---

const playTickSound = () => {
  try {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);

    gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.1);
  } catch (e) {
    console.debug('Audio feedback not supported or blocked');
  }
};

const playCircuitSound = (type: 'start' | 'rest' | 'finish') => {
  try {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = type === 'finish' ? 'triangle' : 'square';
    
    if (type === 'start') { // High pitch beep for WORK
      oscillator.frequency.setValueAtTime(1000, audioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(600, audioCtx.currentTime + 0.3);
    } else if (type === 'rest') { // Low pitch for REST
      oscillator.frequency.setValueAtTime(400, audioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(200, audioCtx.currentTime + 0.3);
    } else { // Fanfare for finish
      oscillator.frequency.setValueAtTime(500, audioCtx.currentTime);
      oscillator.frequency.linearRampToValueAtTime(1200, audioCtx.currentTime + 0.5);
    }

    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.5);
  } catch (e) { console.debug('Audio error'); }
};

const triggerHaptic = (type: 'light' | 'medium' | 'success' = 'light') => {
  if (window.navigator && window.navigator.vibrate) {
    if (type === 'light') {
      window.navigator.vibrate(15);
    } else if (type === 'medium') {
      window.navigator.vibrate(30);
    } else if (type === 'success') {
      window.navigator.vibrate([40, 30, 40]);
    }
  }
};

// --- Back Button Handler ---
const BackButtonHandler = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    window.history.pushState(null, document.title, window.location.href);
    const handlePopState = (event: PopStateEvent) => {
      if (location.pathname !== '/') {
        navigate('/');
      } else {
        window.history.pushState(null, document.title, window.location.href);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [location, navigate]);

  return null;
};

// --- Utils ---

const getStartOfWeek = (d: Date) => {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(date.setDate(diff)).setHours(0, 0, 0, 0);
};

const formatDuration = (ms: number) => {
  if (ms <= 0 || isNaN(ms)) return "00:00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

const formatDurationFull = (ms: number) => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  return `${minutes}m ${seconds}s`;
};

// Helper to resize image to prevent localStorage quota exceeded
const processImageForStorage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = document.createElement('img');
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 250; // Reduced from 300
        const MAX_HEIGHT = 250;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7)); // Reduced quality from 0.8
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

// Helper to resize image for scanning (higher resolution for text readability, but controlled size)
const processImageForScan = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = document.createElement('img');
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 1024; // Slightly reduced for speed/reliability
        const MAX_HEIGHT = 1024;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        console.log("Image processed for scan. Length:", dataUrl.length);
        resolve(dataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

// --- Components ---

const ProfileDialog = ({ currentImage, onUpdate, onClose }: { currentImage: string | null, onUpdate: (img: string | null) => void, onClose: () => void }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const processedImage = await processImageForStorage(file);
        onUpdate(processedImage);
        triggerHaptic('success');
      } catch (err) {
        alert('Erro ao processar imagem.');
      }
    }
  };

  const handleBackup = async () => {
    try {
      const data = await db.exportData();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `titanlift-backup-${new Date().toISOString().slice(0,10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      triggerHaptic('success');
    } catch (e) {
      alert("Erro ao criar backup");
    }
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (!window.confirm("Isso substituirá seus dados atuais pelo backup. Deseja continuar?")) {
      e.target.value = ''; // Reset input
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        await db.importData(data);
        
        // Se a imagem de usuário veio no backup, atualize a UI
        if (data.userImage) {
           onUpdate(data.userImage);
        }

        triggerHaptic('success');
        alert('Dados restaurados com sucesso! O aplicativo será recarregado.');
        window.location.reload();
      } catch (err) {
        alert('Arquivo de backup inválido ou corrompido.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-6 animate-in fade-in duration-200">
      <div className="bg-gray-900 border border-gray-800 w-full max-w-sm rounded-[32px] p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button onClick={onClose} className="absolute right-4 top-4 text-gray-500 hover:text-white bg-gray-800 p-1 rounded-full"><X size={20}/></button>
        
        <div className="text-center mb-6">
          <div className="w-24 h-24 rounded-full mx-auto mb-4 bg-gray-800 border-2 border-dashed border-gray-700 flex items-center justify-center overflow-hidden relative group">
            {currentImage ? (
              <img src={currentImage} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <User size={40} className="text-gray-600" />
            )}
          </div>
          <h2 className="text-xl font-black text-white">Configurações</h2>
          <p className="text-gray-400 text-xs">Perfil e Dados</p>
        </div>

        <div className="space-y-3 mb-8">
          <p className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1 ml-1">Foto de Perfil</p>
          <input type="file" accept="image/*" capture="user" ref={cameraInputRef} className="hidden" onChange={handleFileChange} />
          <button onClick={() => cameraInputRef.current?.click()} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all">
            <Camera size={16} /> Tirar Foto
          </button>

          <input type="file" accept="image/*" ref={fileInputRef} className="hidden" onChange={handleFileChange} />
          <button onClick={() => fileInputRef.current?.click()} className="w-full bg-gray-800 hover:bg-gray-700 text-gray-200 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all">
            <ImageIcon size={16} /> Galeria
          </button>

          {currentImage && (
            <button onClick={() => { onUpdate(null); triggerHaptic('medium'); }} className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-500 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all border border-red-500/20">
              <Trash2 size={16} /> Remover Foto
            </button>
          )}
        </div>

        <div className="w-full h-px bg-gray-800 mb-6" />

        <div className="space-y-3">
          <p className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1 ml-1">Backup e Migração</p>
          <p className="text-[10px] text-gray-400 mb-2 ml-1 leading-relaxed">
            Exporte seus dados para um arquivo seguro (JSON) para backup ou para importar em outro dispositivo.
          </p>
          <button onClick={handleBackup} className="w-full bg-emerald-600/10 border border-emerald-500/30 text-emerald-500 hover:bg-emerald-600/20 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all">
            <Download size={16} /> Baixar Backup (JSON)
          </button>

          <input type="file" accept=".json" ref={restoreInputRef} className="hidden" onChange={handleRestore} />
          <button onClick={() => restoreInputRef.current?.click()} className="w-full bg-gray-800 border border-gray-700 text-gray-300 hover:bg-gray-700 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all">
            <Upload size={16} /> Restaurar / Importar
          </button>
          <div className="flex items-center gap-2 justify-center mt-2 px-2 py-1.5 bg-gray-800/50 rounded-lg border border-gray-800">
             <ShieldCheck size={12} className="text-emerald-500" />
             <p className="text-[9px] text-gray-400 font-medium">Formato Seguro & Criptografado no Dispositivo</p>
          </div>
        </div>
      </div>
    </div>
  );
};

const ExitConfirmDialog = ({ onCancel, onConfirm }: { onCancel: () => void, onConfirm: () => void }) => (
  <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-6">
    <div className="bg-gray-900 border border-gray-800 w-full max-sm rounded-[32px] p-6 shadow-2xl animate-in zoom-in-95 duration-200 text-center">
      <div className="bg-indigo-500/10 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5">
        <Dumbbell size={28} className="text-indigo-500" />
      </div>
      <h2 className="text-lg font-black text-white mb-2">Sair para o Início?</h2>
      <p className="text-gray-400 text-xs mb-6 leading-relaxed">
        Seu progresso atual fica salvo. O tempo total da academia continua contando.
      </p>
      <div className="flex flex-col gap-2.5">
        <button 
          onClick={onConfirm}
          className="w-full bg-red-600 hover:bg-red-700 text-white py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-[0.98]"
        >
          Sair do Treino Atual
        </button>
        <button 
          onClick={onCancel}
          className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-[0.98]"
        >
          Continuar Malhando
        </button>
      </div>
    </div>
  </div>
);

const PlateCalculator = ({ weight, onClose }: { weight: number, onClose: () => void }) => {
  const barWeight = 20;
  const targetSide = (weight - barWeight) / 2;
  const availablePlates = [25, 20, 15, 10, 5, 2, 1];
  
  const calculatePlates = (target: number) => {
    let remaining = target;
    const result: number[] = [];
    availablePlates.forEach(plate => {
      while (remaining >= plate) {
        result.push(plate);
        remaining -= plate;
      }
    });
    return result;
  };

  const plates = targetSide > 0 ? calculatePlates(targetSide) : [];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-6">
      <div className="bg-gray-900 border border-gray-800 w-full max-w-xs rounded-3xl p-5 shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex justify-between items-center mb-5">
          <h3 className="font-black text-indigo-400 uppercase text-[10px] tracking-widest">Anilhas (por lado)</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18}/></button>
        </div>
        <div className="text-center mb-5">
          <p className="text-3xl font-black text-white">{weight} <span className="text-xs text-gray-500">kg</span></p>
          <p className="text-[9px] text-gray-500 uppercase mt-1">Total com Barra de 20kg</p>
        </div>
        <div className="space-y-1.5">
          {plates.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 justify-center">
              {plates.map((p, i) => (
                <div key={i} className="bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 px-2.5 py-1 rounded-lg text-[10px] font-black">
                  {p}kg
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-center text-gray-600 italic">Peso apenas da barra.</p>
          )}
        </div>
        <button onClick={onClose} className="w-full mt-6 bg-gray-800 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider">Fechar</button>
      </div>
    </div>
  );
};

const Navbar = () => {
  const location = useLocation();
  const isActive = (path: string) => location.pathname === path ? "text-indigo-500" : "text-gray-400 hover:text-indigo-400";

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 px-6 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-between items-center z-50 md:top-0 md:bottom-auto md:flex-col md:w-20 md:h-screen md:border-r md:border-t-0">
      <Link to="/" className={`p-2 ${isActive('/')}`}><LayoutDashboard size={22} /></Link>
      <Link to="/workouts" className={`p-2 ${isActive('/workouts')}`}><Dumbbell size={22} /></Link>
      <Link to="/circuit" className={`p-2 ${isActive('/circuit')}`}><Zap size={22} /></Link>
      <Link to="/scan" className={`p-2 ${isActive('/scan')}`}><ScanIcon size={22} /></Link>
      <Link to="/progress" className={`p-2 ${isActive('/progress')}`}><TrendingUp size={22} /></Link>
      <Link to="/history" className={`p-2 ${isActive('/history')}`}><HistoryIcon size={22} /></Link>
    </nav>
  );
};

const RestTimer = ({ exerciseId }: { exerciseId: string }) => {
  const PREF_MIN_KEY = `titanlift_pref_rest_min_${exerciseId}`;
  const PREF_SEC_KEY = `titanlift_pref_rest_sec_${exerciseId}`;
  const END_TIME_KEY = `titanlift_rest_end_${exerciseId}`;

  const [minInput, setMinInput] = useState<number | ''>(() => {
    try {
      return parseInt(localStorage.getItem(PREF_MIN_KEY) || '1');
    } catch { return 1; }
  });
  const [secInput, setSecInput] = useState<number | ''>(() => {
    try {
      return parseInt(localStorage.getItem(PREF_SEC_KEY) || '30');
    } catch { return 30; }
  });
  const [timeLeft, setTimeLeft] = useState(0);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    localStorage.setItem(PREF_MIN_KEY, minInput.toString());
  }, [minInput, PREF_MIN_KEY]);
  
  useEffect(() => {
    localStorage.setItem(PREF_SEC_KEY, secInput.toString());
  }, [secInput, PREF_SEC_KEY]);

  useEffect(() => {
    const checkTimer = () => {
      const endTimeStr = localStorage.getItem(END_TIME_KEY);
      if (endTimeStr) {
        const remaining = parseInt(endTimeStr) - Date.now();
        if (remaining > 0) {
          setTimeLeft(Math.floor(remaining / 1000));
          setIsActive(true);
        } else {
          localStorage.removeItem(END_TIME_KEY);
          setIsActive(false);
          setTimeLeft(0);
        }
      }
    };

    checkTimer();
    const interval = setInterval(checkTimer, 1000);
    
    const handleStartTimer = (e: any) => {
      if (e.detail.exerciseId === exerciseId) startTimer();
    };
    window.addEventListener('titanlift_start_rest', handleStartTimer);

    return () => {
      clearInterval(interval);
      window.removeEventListener('titanlift_start_rest', handleStartTimer);
    };
  }, [exerciseId]);

  const startTimer = () => {
    const m = typeof minInput === 'number' ? minInput : 0;
    const s = typeof secInput === 'number' ? secInput : 0;
    const totalSeconds = (m * 60) + s;
    if (totalSeconds > 0) {
      const endTime = Date.now() + (totalSeconds * 1000);
      localStorage.setItem(END_TIME_KEY, endTime.toString());
      setTimeLeft(totalSeconds);
      setIsActive(true);
    }
  };

  const togglePause = () => {
    if (isActive) {
      localStorage.removeItem(END_TIME_KEY);
      setIsActive(false);
    } else {
      if (timeLeft > 0) {
        const endTime = Date.now() + (timeLeft * 1000);
        localStorage.setItem(END_TIME_KEY, endTime.toString());
        setIsActive(true);
      } else {
        startTimer();
      }
    }
  };

  const resetTimer = () => {
    localStorage.removeItem(END_TIME_KEY);
    setIsActive(false);
    setTimeLeft(0);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-gray-800/60 border border-gray-700/50 rounded-xl p-1 px-2.5 flex items-center justify-start gap-2.5">
      <div className="flex items-center gap-1.5">
        <Timer size={11} className="text-indigo-400" />
        <span className="text-[7px] font-black text-gray-500 uppercase tracking-widest">Descanso</span>
      </div>
      
      <div className="flex items-center gap-2">
        {timeLeft > 0 ? (
          <div className="flex items-center gap-1.5">
            <span className={`text-[13px] font-black tabular-nums tracking-[0.1em] px-1.5 py-0.5 bg-gray-950/50 rounded-lg border border-gray-800/50 ${timeLeft < 10 ? 'text-red-500 animate-pulse' : 'text-indigo-400'}`}>
              {formatTime(timeLeft)}
            </span>
            <div className="flex gap-0.5">
              <button onClick={togglePause} className="p-1 bg-indigo-600/20 text-indigo-400 rounded-lg hover:bg-indigo-600/30 active:scale-90 transition-all border border-indigo-500/20">
                {isActive ? <Pause size={10} /> : <Play size={10} fill="currentColor" />}
              </button>
              <button onClick={resetTimer} className="p-1 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 active:scale-90 transition-all border border-gray-600">
                <RotateCcw size={10} />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5">
              <input 
                type="number" 
                value={minInput === 0 ? '' : minInput}
                placeholder="0"
                onChange={(e) => setMinInput(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                className="bg-gray-900 border border-gray-700 w-8 text-center rounded-lg py-0.5 text-[14px] font-black text-white outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <span className="text-gray-700 font-black text-[10px]">:</span>
              <input 
                type="number" 
                value={secInput === 0 ? '' : secInput}
                placeholder="0"
                onChange={(e) => setSecInput(e.target.value === '' ? 0 : Math.min(59, Math.max(0, Number(e.target.value))))}
                className="bg-gray-900 border border-gray-700 w-8 text-center rounded-lg py-0.5 text-[14px] font-black text-white outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <button 
              onClick={startTimer}
              className="bg-indigo-600 hover:bg-indigo-700 text-white p-1 rounded-lg shadow-lg active:scale-90 transition-all"
            >
              <Play size={11} fill="currentColor" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// --- Home View ---

const Home = ({ prs, sessions, templates }: { prs: PersonalRecord[], sessions: WorkoutSession[], templates: WorkoutTemplate[] }) => {
  const [quote, setQuote] = useState("A disciplina é o destino.");
  const [activeDuration, setActiveDuration] = useState<string>("00:00:00");
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [timerIsRunning, setTimerIsRunning] = useState(false);
  
  // Profile Picture State
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [showProfileDialog, setShowProfileDialog] = useState(false);

  useEffect(() => {
    // Load profile image from DB
    db.getUserImage().then(setProfileImage);
  }, []);

  const handleProfileUpdate = (img: string | null) => {
    db.saveUserImage(img);
    setProfileImage(img);
  };

  useEffect(() => {
    getMotivationalQuote().then(setQuote);
    
    const interval = setInterval(() => {
      const startTimeKey = 'titanlift_active_start_time';
      const elapsedTimeKey = 'titanlift_active_elapsed_time';
      const timerRunningKey = 'titanlift_timer_is_running';
      
      const lastActiveTemplate = localStorage.getItem('titanlift_last_active_template');
      const keysInternal = Object.keys(localStorage);
      const activeDraftKeys = keysInternal.filter(k => k.startsWith('titanlift_draft_'));
      
      if (activeDraftKeys.length > 0) {
        const found = activeDraftKeys.find(k => k.includes(lastActiveTemplate || '')) || activeDraftKeys[0];
        setActiveTemplateId(found.replace('titanlift_draft_', ''));
      } else {
        setActiveTemplateId(null);
      }

      const isRunning = localStorage.getItem(timerRunningKey) === 'true';
      setTimerIsRunning(isRunning);
      
      let totalMs = parseInt(localStorage.getItem(elapsedTimeKey) || '0');
      if (isRunning) {
        const startTime = localStorage.getItem(startTimeKey);
        if (startTime) {
          totalMs += Date.now() - parseInt(startTime);
        }
      }
      setActiveDuration(formatDuration(totalMs));
      
    }, 200);
    
    return () => clearInterval(interval);
  }, []);

  const handleTimerStart = () => {
    localStorage.setItem('titanlift_active_start_time', Date.now().toString());
    localStorage.setItem('titanlift_timer_is_running', 'true');
    setTimerIsRunning(true);
    triggerHaptic('light');
  };

  const handleTimerPause = () => {
    const startTime = localStorage.getItem('titanlift_active_start_time');
    const elapsed = parseInt(localStorage.getItem('titanlift_active_elapsed_time') || '0');
    if (startTime) {
      const sessionElapsed = Date.now() - parseInt(startTime);
      localStorage.setItem('titanlift_active_elapsed_time', (elapsed + sessionElapsed).toString());
    }
    localStorage.removeItem('titanlift_active_start_time');
    localStorage.setItem('titanlift_timer_is_running', 'false');
    setTimerIsRunning(false);
    triggerHaptic('light');
  };

  const handleTimerReset = () => {
    if (window.confirm("Zerar cronômetro total?")) {
      localStorage.setItem('titanlift_active_elapsed_time', '0');
      localStorage.removeItem('titanlift_active_start_time');
      localStorage.setItem('titanlift_timer_is_running', 'false');
      setTimerIsRunning(false);
      setActiveDuration("00:00:00");
      triggerHaptic('medium');
    }
  };

  const weekDaysStatus = useMemo(() => {
    const startOfWeek = getStartOfWeek(new Date());
    const days = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
    const status = [false, false, false, false, false, false, false];
    
    sessions.forEach(s => {
      const sessionDate = new Date(s.date);
      if (sessionDate.getTime() >= startOfWeek) {
        let dayIdx = sessionDate.getDay() - 1;
        if (dayIdx === -1) dayIdx = 6;
        status[dayIdx] = true;
      }
    });
    
    return days.map((label, i) => ({ label, active: status[i] }));
  }, [sessions]);

  return (
    <div className="p-6 pb-32 md:pl-28 pt-[max(1rem,env(safe-area-inset-top))] md:pt-10 max-w-4xl mx-auto">
      <header className="mb-8 pt-4 flex justify-between items-start">
        <div>
           <h1 className="text-4xl font-black text-white mb-2 tracking-tight">TitanLift</h1>
           <p className="text-gray-400 italic text-sm">"{quote}"</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setShowProfileDialog(true)}
            className="w-12 h-12 rounded-full bg-gray-900 border border-gray-800 flex items-center justify-center hover:bg-gray-800 transition-all active:scale-95"
          >
            <Settings2 size={20} className="text-gray-400" />
          </button>
          <button 
            onClick={() => setShowProfileDialog(true)}
            className="w-12 h-12 rounded-full bg-gray-800 border-2 border-gray-700 flex items-center justify-center overflow-hidden hover:border-indigo-500 transition-all active:scale-95 shadow-xl"
          >
            {profileImage ? (
              <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <User size={20} className="text-gray-400" />
            )}
          </button>
        </div>
      </header>

      {showProfileDialog && (
        <ProfileDialog 
          currentImage={profileImage} 
          onUpdate={handleProfileUpdate} 
          onClose={() => setShowProfileDialog(false)} 
        />
      )}

      <div className="bg-gray-900/50 border border-gray-800 rounded-3xl p-4 mb-6">
        <div className="flex justify-between items-center mb-3 px-1">
          <h2 className="text-[10px] font-black uppercase tracking-widest text-gray-500">Sua Semana</h2>
        </div>
        <div className="flex justify-between items-center px-1">
          {weekDaysStatus.map((day, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-black transition-all duration-500 ${day.active ? 'bg-indigo-600 text-white shadow-[0_0_10px_rgba(99,102,241,0.4)]' : 'bg-gray-800 text-gray-500 border border-gray-700'}`}>
                {day.active ? <CheckCircle2 size={14} /> : day.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={`border rounded-[2rem] p-6 mb-10 transition-all duration-500 ${activeTemplateId ? 'bg-gradient-to-br from-indigo-900/30 to-indigo-950/50 border-indigo-500/30' : 'bg-gradient-to-br from-gray-900 to-slate-950 border-gray-800'}`}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <Clock size={18} className={timerIsRunning ? 'text-indigo-400 animate-pulse' : 'text-gray-500'} />
            <h2 className="text-[11px] font-black uppercase tracking-widest text-gray-300">Tempo Total</h2>
          </div>
          {activeTemplateId && (
            <Link to={`/active/${activeTemplateId}?resume=true`} className="text-[9px] font-black uppercase bg-indigo-600/20 px-2.5 py-0.5 rounded-full text-indigo-400 border border-indigo-500/20">Retomar</Link>
          )}
        </div>
        
        <div className="text-center py-2">
          <span className={`text-5xl font-black tabular-nums tracking-tighter ${activeDuration !== '00:00:00' ? 'text-white' : 'text-gray-700'}`}>
            {activeDuration}
          </span>
          
          <div className="flex items-center justify-center gap-3 mt-6 bg-gray-950/40 p-2 rounded-[1.5rem] border border-gray-800/50 max-w-[240px] mx-auto overflow-hidden">
            <button 
              onClick={handleTimerReset}
              className="p-2.5 bg-gray-800 text-gray-400 rounded-xl border border-gray-700 active:scale-90 transition-all hover:text-red-400"
            >
              <RotateCcw size={15} />
            </button>
            
            <div className="flex items-center gap-2 flex-1">
              {timerIsRunning ? (
                <button 
                  onClick={handleTimerPause}
                  className="flex-1 py-2.5 rounded-xl border transition-all active:scale-90 flex items-center justify-center bg-amber-500/10 border-amber-500/40 text-amber-500"
                >
                  <Pause size={18} fill="currentColor" />
                </button>
              ) : (
                <button 
                  onClick={handleTimerStart}
                  className="flex-1 py-2.5 rounded-xl border transition-all active:scale-90 flex items-center justify-center bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-600/20"
                >
                  <Play size={18} fill="currentColor" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <section className="mb-8">
        <div className="flex justify-between items-end mb-4">
          <h2 className="text-lg font-bold text-gray-100">Planos</h2>
          <Link to="/workouts" className="text-indigo-400 text-xs font-medium flex items-center gap-1 hover:underline">
            Ver Todos <ArrowRight size={12} />
          </Link>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {templates.slice(0, 4).map(template => (
            <Link 
              key={template.id} 
              to={`/active/${template.id}`}
              className="bg-gradient-to-br from-gray-800/50 to-slate-950 border border-gray-700/50 p-5 rounded-3xl hover:border-indigo-500/50 hover:from-gray-800 hover:to-slate-900 transition-all group relative overflow-hidden shadow-lg"
            >
              <div className="relative z-10">
                <h3 className="text-base font-bold text-gray-100 group-hover:text-indigo-400 mb-0.5">{template.name}</h3>
                <p className="text-gray-500 text-[10px] mb-3 line-clamp-1">{template.description}</p>
                <div className="flex items-center text-indigo-500 font-bold text-[10px] uppercase tracking-wider">
                  Iniciar <Play size={10} className="ml-1 fill-current" />
                </div>
              </div>
              <Dumbbell className="absolute -right-3 -bottom-3 text-gray-800/10 group-hover:text-indigo-500/10 transition-colors" size={70} />
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link to="/scan" className="bg-gradient-to-br from-gray-900 to-slate-950 border border-gray-800 p-4 rounded-3xl flex items-center justify-between group hover:brightness-110 transition-all shadow-md">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 p-2 rounded-xl shadow-lg shadow-emerald-600/20"><ScanIcon size={18} className="text-white" /></div>
            <div>
              <h3 className="font-bold text-sm">Scan de Foto</h3>
              <p className="text-gray-500 text-[10px]">Ler print de treino</p>
            </div>
          </div>
          <ChevronRight size={16} className="text-emerald-500" />
        </Link>
        <Link to="/circuit" className="bg-gradient-to-br from-gray-900 to-slate-950 border border-gray-800 p-4 rounded-3xl flex items-center justify-between group hover:brightness-110 transition-all shadow-md">
          <div className="flex items-center gap-3">
            <div className="bg-amber-600 p-2 rounded-xl shadow-lg shadow-amber-600/20"><Zap size={18} className="text-white" /></div>
            <div>
              <h3 className="font-bold text-sm">Circuito</h3>
              <p className="text-gray-500 text-[10px]">Timer HIIT/Tabata</p>
            </div>
          </div>
          <ChevronRight size={16} className="text-amber-500" />
        </Link>
      </div>
    </div>
  );
};

// --- Circuit Mode Component ---
const CircuitMode = ({ availableExercises }: { availableExercises: Exercise[] }) => {
  const [mode, setMode] = useState<'setup' | 'active' | 'summary'>('setup');
  const [config, setConfig] = useState({
    workTime: 45,
    restTime: 15,
    rounds: 3,
    stations: [] as Exercise[]
  });
  
  // Helper state for inputs
  const [workMin, setWorkMin] = useState(0);
  const [workSec, setWorkSec] = useState(45);
  const [restMin, setRestMin] = useState(0);
  const [restSec, setRestSec] = useState(15);

  // Load config from DB
  useEffect(() => {
    db.getCircuitSettings().then(savedConfig => {
      if (savedConfig) {
        setConfig(savedConfig);
        setWorkMin(Math.floor(savedConfig.workTime / 60));
        setWorkSec(savedConfig.workTime % 60);
        setRestMin(Math.floor(savedConfig.restTime / 60));
        setRestSec(savedConfig.restTime % 60);
      }
    });
  }, []);

  // Save config to DB whenever it changes
  useEffect(() => {
    if (config.stations.length > 0) {
      db.saveCircuitSettings(config);
    }
  }, [config]);
  
  // Timer State
  const [timeLeft, setTimeLeft] = useState(0);
  const [currentRound, setCurrentRound] = useState(1);
  const [currentStationIdx, setCurrentStationIdx] = useState(0);
  const [isWork, setIsWork] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [showAddStation, setShowAddStation] = useState(false);
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isRunning && timeLeft > 0) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => prev - 1);
        if (timeLeft <= 4 && timeLeft > 1) playTickSound(); // Countdown effect
      }, 1000);
    } else if (isRunning && timeLeft === 0) {
      handleIntervalSwitch();
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, timeLeft]);

  const handleIntervalSwitch = () => {
    // Logic for switching intervals
    if (isWork) {
      // Work finished, switch to Rest
      playCircuitSound('rest');
      triggerHaptic('medium');
      setIsWork(false);
      setTimeLeft(config.restTime);
    } else {
      // Rest finished, move to next station or round
      nextStation();
    }
  };

  const nextStation = () => {
    if (currentStationIdx < config.stations.length - 1) {
      // Next station
      setCurrentStationIdx(prev => prev + 1);
      setIsWork(true);
      setTimeLeft(config.workTime);
      playCircuitSound('start');
      triggerHaptic('success');
    } else {
      // End of stations list
      if (currentRound < config.rounds) {
        // Next round
        setCurrentRound(prev => prev + 1);
        setCurrentStationIdx(0);
        setIsWork(true);
        setTimeLeft(config.workTime);
        playCircuitSound('start');
        triggerHaptic('success');
      } else {
        // Finish Circuit
        setIsRunning(false);
        setMode('summary');
        playCircuitSound('finish');
        triggerHaptic('success');
      }
    }
  };

  const prevStation = () => {
    if (currentStationIdx > 0) {
      setCurrentStationIdx(prev => prev - 1);
      setIsWork(true);
      setTimeLeft(config.workTime);
    } else if (currentRound > 1) {
      setCurrentRound(prev => prev - 1);
      setCurrentStationIdx(config.stations.length - 1);
      setIsWork(true);
      setTimeLeft(config.workTime);
    }
  };

  const startCircuit = () => {
    if (config.stations.length === 0) {
      alert("Adicione pelo menos 1 exercício (estação)!");
      return;
    }
    // Update config from inputs before starting
    const totalWork = (workMin * 60) + workSec;
    const totalRest = (restMin * 60) + restSec;
    const newConfig = { ...config, workTime: totalWork, restTime: totalRest };
    setConfig(newConfig);
    db.saveCircuitSettings(newConfig);

    setMode('active');
    setTimeLeft(10); // 10s prep
    setIsWork(false); // Treat prep as "rest" visually but with different text
    setCurrentRound(1);
    setCurrentStationIdx(-1); // Indicator for prep
    setIsRunning(true);
    triggerHaptic('success');
  };

  const skipPrep = () => {
    setCurrentStationIdx(0);
    setIsWork(true);
    setTimeLeft(config.workTime);
    playCircuitSound('start');
  };

  const addStation = (ex: Exercise) => {
    setConfig(prev => ({ ...prev, stations: [...prev.stations, ex] }));
    setShowAddStation(false);
  };

  const removeStation = (idx: number) => {
    const newStations = [...config.stations];
    newStations.splice(idx, 1);
    setConfig(prev => ({ ...prev, stations: newStations }));
  };

  if (mode === 'setup') {
    return (
      <div className="p-6 pb-32 md:pl-28 md:pt-10 max-w-4xl mx-auto animate-in fade-in">
        <h1 className="text-3xl font-black mb-2 pt-4 flex items-center gap-2">
          <Zap className="text-amber-500 fill-amber-500" /> Circuito
        </h1>
        <div className="bg-gray-900/50 p-4 rounded-2xl border border-gray-800 mb-6">
          <p className="text-xs text-gray-400 leading-relaxed">
            <span className="text-white font-bold">O circuito na academia</span> é um método de treinamento dinâmico que combina vários exercícios em sequência (estações), com pouco ou nenhum descanso entre eles. Focado em alta intensidade, trabalha força, resistência cardiovascular e muscular simultaneamente.
          </p>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
             <div className="bg-gray-900 border border-gray-800 p-3 rounded-2xl text-center">
                <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest block mb-1">Exercício (min:seg)</label>
                <div className="flex items-center justify-center gap-1">
                  <input type="number" value={workMin} onChange={e => setWorkMin(Math.max(0, Number(e.target.value)))} className="bg-transparent text-2xl font-black text-white text-center w-12 outline-none" placeholder="0" />
                  <span className="text-gray-600 font-bold">:</span>
                  <input type="number" value={workSec} onChange={e => setWorkSec(Math.min(59, Math.max(0, Number(e.target.value))))} className="bg-transparent text-2xl font-black text-white text-center w-12 outline-none" placeholder="00" />
                </div>
             </div>
             <div className="bg-gray-900 border border-gray-800 p-3 rounded-2xl text-center">
                <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest block mb-1">Descanso (min:seg)</label>
                <div className="flex items-center justify-center gap-1">
                  <input type="number" value={restMin} onChange={e => setRestMin(Math.max(0, Number(e.target.value)))} className="bg-transparent text-2xl font-black text-white text-center w-12 outline-none" placeholder="0" />
                  <span className="text-gray-600 font-bold">:</span>
                  <input type="number" value={restSec} onChange={e => setRestSec(Math.min(59, Math.max(0, Number(e.target.value))))} className="bg-transparent text-2xl font-black text-white text-center w-12 outline-none" placeholder="00" />
                </div>
             </div>
             <div className="bg-gray-900 border border-gray-800 p-3 rounded-2xl text-center">
                <label className="text-[9px] font-black uppercase text-gray-500 tracking-widest block mb-1">Rounds</label>
                <input type="number" value={config.rounds} onChange={e => setConfig({...config, rounds: Number(e.target.value)})} className="bg-transparent text-2xl font-black text-white text-center w-full outline-none" />
             </div>
          </div>

          <div>
             <div className="flex justify-between items-center mb-2">
                <h3 className="text-sm font-bold text-gray-300">Estações ({config.stations.length})</h3>
                <button onClick={() => setShowAddStation(true)} className="text-[10px] font-black uppercase bg-indigo-600 px-3 py-1.5 rounded-lg text-white">Adicionar</button>
             </div>
             
             {config.stations.length === 0 ? (
               <div className="text-center py-8 border-2 border-dashed border-gray-800 rounded-2xl">
                 <p className="text-gray-600 text-xs">Nenhuma estação configurada.</p>
               </div>
             ) : (
               <div className="space-y-2">
                 {config.stations.map((s, i) => (
                   <div key={i} className="bg-gray-900 border border-gray-800 p-3 rounded-xl flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <span className="bg-gray-800 w-6 h-6 flex items-center justify-center rounded-full text-[10px] font-bold text-gray-500">{i+1}</span>
                        <span className="text-sm font-bold text-gray-200">{s.name}</span>
                      </div>
                      <button onClick={() => removeStation(i)} className="text-red-500 bg-red-500/10 p-1.5 rounded-lg"><Trash2 size={14}/></button>
                   </div>
                 ))}
               </div>
             )}
          </div>

          <button onClick={startCircuit} className="w-full bg-amber-600 hover:bg-amber-500 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-lg shadow-amber-600/20 active:scale-95 transition-all flex items-center justify-center gap-2">
            <Play size={18} fill="currentColor" /> Iniciar Circuito
          </button>
        </div>

        {showAddStation && (
          <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[200] flex flex-col p-6 animate-in slide-in-from-bottom-10 duration-200">
             <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-black text-white">Adicionar Estação</h2>
                <button onClick={() => setShowAddStation(false)} className="bg-gray-800 p-2 rounded-full text-white"><X size={20} /></button>
             </div>
             <div className="flex-1 overflow-y-auto space-y-2 pr-2 no-scrollbar">
                {availableExercises.map(ex => (
                   <button key={ex.id} onClick={() => addStation(ex)} className="w-full bg-gray-900 border border-gray-800 p-4 rounded-2xl text-left hover:border-amber-500 transition-colors flex justify-between items-center group">
                      <span className="font-bold text-gray-300 group-hover:text-white">{ex.name}</span>
                      <PlusCircle size={18} className="text-gray-600 group-hover:text-amber-500" />
                   </button>
                ))}
             </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'active') {
    const isPrep = currentStationIdx === -1;
    const currentEx = isPrep ? { name: "Prepare-se" } : config.stations[currentStationIdx];
    const nextEx = !isPrep && currentStationIdx < config.stations.length - 1 
      ? config.stations[currentStationIdx + 1] 
      : (currentRound < config.rounds ? config.stations[0] : null);

    return (
      <div className={`fixed inset-0 z-[200] flex flex-col items-center justify-center p-6 transition-colors duration-500 ${isWork && !isPrep ? 'bg-amber-600' : 'bg-slate-900'}`}>
         <div className="w-full max-w-md flex-1 flex flex-col justify-between py-10">
            <div className="flex justify-between items-start text-white/80">
               <div>
                  <p className="text-xs font-black uppercase tracking-widest opacity-70">Round</p>
                  <p className="text-2xl font-black">{currentRound} <span className="text-sm opacity-50">/ {config.rounds}</span></p>
               </div>
               <button onClick={() => setMode('setup')} className="bg-black/20 p-2 rounded-full"><X size={24} /></button>
            </div>

            <div className="text-center">
               <div className="mb-8">
                  <span className={`inline-block px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-4 ${isWork && !isPrep ? 'bg-white text-amber-600' : 'bg-indigo-500 text-white'}`}>
                    {isPrep ? "Preparação" : (isWork ? "ATIVIDADE (WORK)" : "DESCANSO (REST)")}
                  </span>
                  <h1 className="text-4xl md:text-5xl font-black text-white leading-tight mb-2">
                    {isWork || isPrep ? currentEx.name : "Respire Fundo"}
                  </h1>
                  {!isWork && nextEx && (
                    <p className="text-white/60 text-sm font-medium animate-pulse">
                      Próximo: {nextEx.name}
                    </p>
                  )}
               </div>

               <div className="text-[10rem] leading-none font-black text-white tabular-nums tracking-tighter drop-shadow-lg">
                  {timeLeft}
               </div>
               
               {isPrep && (
                 <button onClick={skipPrep} className="mt-4 text-xs font-bold uppercase tracking-widest text-white/50 hover:text-white border border-white/20 px-4 py-2 rounded-full">
                   Pular Preparação
                 </button>
               )}
            </div>

            <div className="flex gap-4 justify-center items-center">
               <button onClick={prevStation} className="bg-black/20 text-white p-4 rounded-full active:scale-95 transition-transform hover:bg-black/30">
                  <ArrowLeft size={24} />
               </button>
               <button onClick={() => setIsRunning(!isRunning)} className="bg-white text-black p-6 rounded-full shadow-2xl active:scale-95 transition-transform">
                  {isRunning ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" />}
               </button>
               <button onClick={nextStation} className="bg-black/20 text-white p-4 rounded-full active:scale-95 transition-transform hover:bg-black/30">
                  <ArrowRight size={24} />
               </button>
            </div>
         </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-black animate-in zoom-in-95">
       <Trophy size={80} className="text-amber-500 mb-6" />
       <h1 className="text-4xl font-black text-white mb-2">Circuito Finalizado!</h1>
       <p className="text-gray-400 mb-10">Parabéns pelo esforço intenso.</p>
       <button onClick={() => setMode('setup')} className="bg-gray-800 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest">
         Voltar
       </button>
    </div>
  );
};

// --- Scan Workout Component ---

const ScanWorkout = ({ onAddTemplate, exercisesList, onAddExercises }: { 
  onAddTemplate: (t: WorkoutTemplate) => void,
  exercisesList: Exercise[],
  onAddExercises: (e: Exercise[]) => void
}) => {
  const [loading, setLoading] = useState(false);
  const [scannedData, setScannedData] = useState<any>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    triggerHaptic('light');

    try {
      const base64 = await processImageForScan(file);
      setPreview(base64);
      
      const data = await scanWorkoutFromImage(base64);
      setScannedData(data);
      triggerHaptic('success');
    } catch (err: any) {
      console.error(err);
      // More descriptive error message for user
      const msg = err.message || "Erro desconhecido";
      alert(`Erro ao analisar imagem: ${msg}. Verifique a internet e tente uma foto mais clara.`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveScanned = () => {
    if (!scannedData) return;

    // 1. Criar novos exercícios que não existem na lista
    const newExsToAdd: Exercise[] = [];
    const templateExIds: string[] = [];

    scannedData.exercises.forEach((scEx: any) => {
      let existing = exercisesList.find(e => e.name.toLowerCase() === scEx.name.toLowerCase());
      if (!existing) {
        const newEx: Exercise = {
          id: `scanned-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          name: scEx.name,
          category: 'Escaneado'
        };
        newExsToAdd.push(newEx);
        templateExIds.push(newEx.id);
      } else {
        templateExIds.push(existing.id);
      }
    });

    if (newExsToAdd.length > 0) onAddExercises([...exercisesList, ...newExsToAdd]);

    const newTemplate: WorkoutTemplate = {
      id: `template-sc-${Date.now()}`,
      name: scannedData.workoutName || "Treino Escaneado",
      description: `Importado via IA em ${new Date().toLocaleDateString()}`,
      exercises: templateExIds
    };

    onAddTemplate(newTemplate);
    triggerHaptic('success');
    navigate('/workouts');
  };

  return (
    <div className="p-6 pb-32 md:pl-28 md:pt-10 max-w-4xl mx-auto">
      <h1 className="text-3xl font-black mb-2 pt-4">Escaneamento</h1>
      <p className="text-gray-500 text-xs mb-8">Tire uma foto ou selecione um print de treino da sua galeria.</p>

      {!scannedData && !loading && (
        <div className="space-y-6">
          <label className="block w-full cursor-pointer group">
            <div className="border-2 border-dashed border-gray-800 rounded-[2.5rem] py-16 flex flex-col items-center justify-center gap-4 group-hover:border-indigo-500/50 transition-all bg-gray-900/20 group-active:scale-95">
              <div className="bg-indigo-600/10 p-5 rounded-full text-indigo-500 group-hover:scale-110 transition-transform">
                <ImageIcon size={40} />
              </div>
              <p className="text-sm font-bold text-gray-300">Selecione Foto ou Print</p>
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-black">Galeria de Imagens</p>
            </div>
            {/* Added onClick to reset value, allowing re-selection of the same file if it fails */}
            <input type="file" accept="image/*" className="hidden" onClick={(e) => (e.target as HTMLInputElement).value = ''} onChange={handleFileChange} />
          </label>
          
          <div className="bg-indigo-900/10 border border-indigo-500/20 p-4 rounded-3xl flex gap-4 items-center">
             <Lightbulb className="text-indigo-400 shrink-0" size={20} />
             <p className="text-[10px] text-gray-400 leading-relaxed italic">"Nossa IA consegue identificar exercícios, séries e repetições automaticamente para criar seus planos."</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="py-20 text-center flex flex-col items-center gap-6">
          <div className="relative">
             <Loader2 size={60} className="text-indigo-500 animate-spin" />
             <FileSearch size={24} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">Analisando Treino...</h2>
            <p className="text-gray-500 text-xs mt-1">Extraindo dados via Inteligência Artificial</p>
          </div>
        </div>
      )}

      {scannedData && !loading && (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-gray-900 border border-gray-800 rounded-[2rem] p-6 mb-6">
            <div className="flex justify-between items-start mb-6">
               <div>
                  <h2 className="text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">Detectado como</h2>
                  <h3 className="text-xl font-black text-white">{scannedData.workoutName || "Novo Treino"}</h3>
               </div>
               <button onClick={() => setScannedData(null)} className="text-gray-500 p-1.5 hover:text-white"><X size={18} /></button>
            </div>

            <div className="space-y-3 mb-8">
              {scannedData.exercises.map((ex: any, idx: number) => (
                <div key={idx} className="flex justify-between items-center bg-gray-950/50 p-3 rounded-2xl border border-gray-800">
                  <span className="text-sm font-bold text-gray-300">{ex.name}</span>
                  <div className="flex gap-2 text-[10px] font-black uppercase text-gray-500">
                    <span className="bg-gray-800 px-2 py-0.5 rounded-lg">{ex.setsCount || 3} Séries</span>
                    <span className="bg-gray-800 px-2 py-0.5 rounded-lg">{ex.repsSuggested || 12} Reps</span>
                  </div>
                </div>
              ))}
            </div>

            <button 
              onClick={handleSaveScanned}
              className="w-full bg-indigo-600 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-indigo-600/20 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Check size={16} /> Salvar nos Meus Planos
            </button>
          </div>
          
          <div className="flex justify-center">
            <button onClick={() => setScannedData(null)} className="text-gray-500 text-xs font-bold underline decoration-gray-700">Tentar outra imagem</button>
          </div>
        </div>
      )}
    </div>
  );
};

const WorkoutList = ({ 
  templates, 
  onUpdateTemplates,
  exercises,
  onUpdateExercises
}: { 
  templates: WorkoutTemplate[], 
  onUpdateTemplates: (t: WorkoutTemplate[]) => void,
  exercises: Exercise[],
  onUpdateExercises: (e: Exercise[]) => void
}) => {
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editingExerciseId, setEditingExerciseId] = useState<string | null>(null);
  const [isManageMode, setIsManageMode] = useState(false);
  const [tempName, setTempName] = useState("");

  const startEditTemplate = (t: WorkoutTemplate) => {
    setEditingTemplateId(t.id);
    setTempName(t.name);
  };

  const saveEditTemplate = () => {
    if (editingTemplateId && tempName.trim()) {
      const updated = templates.map(t => t.id === editingTemplateId ? { ...t, name: tempName } : t);
      onUpdateTemplates(updated);
      setEditingTemplateId(null);
    }
  };

  const startEditExercise = (ex: Exercise) => {
    setEditingExerciseId(ex.id);
    setTempName(ex.name);
  };

  const saveEditExercise = () => {
    if (editingExerciseId && tempName.trim()) {
      const updated = exercises.map(ex => ex.id === editingExerciseId ? { ...ex, name: tempName } : ex);
      onUpdateExercises(updated);
      setEditingExerciseId(null);
    }
  };

  const deleteTemplate = (id: string) => {
    if (window.confirm("Deseja excluir?")) {
      const updated = templates.filter(t => t.id !== id);
      onUpdateTemplates(updated);
      // Remove from DB directly for immediate effect
      db.deleteTemplate(id);
    }
  };

  const addNewWorkout = () => {
    const newId = `custom-${Date.now()}`;
    const newWorkout: WorkoutTemplate = {
      id: newId,
      name: "Novo Treino",
      description: "Personalizado",
      exercises: []
    };
    onUpdateTemplates([newWorkout, ...templates]);
    setIsManageMode(true);
    setTimeout(() => startEditTemplate(newWorkout), 100);
  };

  return (
    <div className="p-6 pb-32 md:pl-28 md:pt-10 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-8 pt-4">
        <h1 className="text-3xl font-black">Planos</h1>
        <div className="flex gap-2">
          <button 
            onClick={() => {
              setIsManageMode(!isManageMode);
              setEditingTemplateId(null);
              setEditingExerciseId(null);
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-bold text-xs transition-all shadow-sm ${isManageMode ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400'}`}
          >
            <Settings2 size={16} /> {isManageMode ? "Pronto" : "Ajustar"}
          </button>
        </div>
      </div>

      {isManageMode && (
        <div className="mb-8 animate-in fade-in slide-in-from-top-4 bg-gray-900/40 p-4 rounded-3xl border border-gray-800">
          <h2 className="text-indigo-400 font-black text-[9px] uppercase tracking-widest mb-4">Base de Exercícios</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {exercises.map(ex => (
              <div key={ex.id} className="bg-gray-900 border border-gray-800 p-2 rounded-xl flex justify-between items-center gap-1.5">
                {editingExerciseId === ex.id ? (
                  <input 
                    className="bg-gray-800 text-white text-[11px] w-full p-1 rounded-lg outline-none border border-indigo-500"
                    value={tempName}
                    onChange={e => setTempName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveEditExercise()}
                    onBlur={saveEditExercise}
                    autoFocus
                  />
                ) : (
                  <>
                    <span className="text-[10px] truncate font-bold text-gray-100">{ex.name}</span>
                    <button onClick={() => startEditExercise(ex)} className="text-gray-600 hover:text-indigo-400"><Edit2 size={10}/></button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3.5">
        {templates.map(template => (
          <div key={template.id} className="relative group">
            <div className={`bg-gradient-to-br from-gray-800/50 to-slate-950 border border-gray-700/50 p-5 rounded-[1.8rem] transition-all shadow-lg ${isManageMode ? 'ring-2 ring-indigo-500/20' : 'hover:border-indigo-500/50 hover:from-gray-800 hover:to-slate-900'}`}>
              <div className="flex justify-between items-start mb-1.5">
                {editingTemplateId === template.id ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input 
                      className="bg-gray-800 border border-indigo-500 rounded-2xl px-3 py-1.5 text-white font-bold outline-none flex-1 text-sm"
                      value={tempName}
                      onChange={e => setTempName(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && saveEditTemplate()}
                      autoFocus
                    />
                    <button onClick={saveEditTemplate} className="text-white bg-emerald-600 p-2 rounded-xl shadow-lg"><Check size={16}/></button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 w-full justify-between">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-base font-black text-gray-100">{template.name}</h3>
                      {isManageMode && (
                        <button onClick={() => startEditTemplate(template)} className="text-gray-500 hover:text-indigo-400 p-1"><Edit2 size={13} /></button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                       {isManageMode ? (
                        <button onClick={() => deleteTemplate(template.id)} className="bg-red-500/10 text-red-500 p-2 rounded-xl border border-red-500/20"><Trash2 size={16}/></button>
                      ) : (
                        <Link to={`/active/${template.id}`} className="bg-indigo-600 p-2 rounded-2xl text-white shadow-lg active:scale-95 transition-all">
                           <Play size={18} fill="currentColor" />
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <p className="text-gray-500 text-[10px] mb-3.5 font-medium">{template.description}</p>
              <div className="flex flex-wrap gap-1.5">
                {template.exercises.map(exId => (
                  <span key={exId} className="bg-gray-800/80 text-gray-400 text-[8px] px-2 py-0.5 rounded-full uppercase font-black tracking-tight">
                    {exercises.find(e => e.id === exId)?.name || 'Exercício'}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      
      <div className="fixed bottom-24 right-6 flex flex-col gap-3 items-center z-50 md:bottom-10 md:right-10">
        <Link to="/" className="bg-gray-800 p-2.5 rounded-full shadow-2xl text-gray-400 border border-gray-700 active:scale-90">
          <HomeIcon size={20} />
        </Link>
        <button onClick={addNewWorkout} className="bg-indigo-600 p-3 rounded-full shadow-2xl text-white border border-indigo-400 active:scale-90">
          <Plus size={22} strokeWidth={3} />
        </button>
      </div>
    </div>
  );
};

const HistoryItem = ({ session }: { session: WorkoutSession }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Calculate stats
  const totalVolume = session.exercises.reduce((acc, ex) => 
    acc + ex.sets.filter(s => s.completed).reduce((v, s) => v + (s.weight * s.reps), 0), 
  0);

  return (
    <div className="bg-gradient-to-br from-gray-900 to-slate-950 border border-gray-800 rounded-3xl overflow-hidden transition-all hover:border-gray-700 shadow-md mb-3">
      <button 
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-5 text-left"
      >
        <div className="flex justify-between items-start">
          <div className="flex-1">
             <h3 className="font-bold text-white text-base mb-1">{session.templateName}</h3>
             <div className="flex flex-wrap items-center gap-3 text-[10px] text-gray-500 uppercase tracking-wider font-bold">
                <div className="flex items-center gap-1"><CalendarDays size={10} /> {new Date(session.date).toLocaleDateString()}</div>
                <div className="flex items-center gap-1"><Clock size={10} /> {formatDurationFull(session.durationMs || 0)}</div>
                <div className="flex items-center gap-1 text-indigo-400"><Dumbbell size={10} /> {totalVolume.toLocaleString('pt-BR')}kg</div>
             </div>
          </div>
          <div className={`p-2 bg-gray-800 rounded-full text-gray-400 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
             <ChevronDown size={16} />
          </div>
        </div>
      </button>

      {isExpanded && (
        <div className="px-5 pb-5 pt-0 animate-in slide-in-from-top-2 fade-in duration-200">
           <div className="w-full h-px bg-gray-800 mb-4" />
           <div className="space-y-4">
             {session.exercises.map((ex, i) => {
               const completedSets = ex.sets.filter(s => s.completed);
               if (completedSets.length === 0) return null;
               
               return (
                <div key={i} className="bg-gray-900/40 rounded-2xl p-3 border border-gray-800/50">
                   <div className="flex justify-between items-baseline mb-2 border-b border-gray-800 pb-2">
                      <span className="text-sm font-bold text-indigo-400">{ex.name}</span>
                      <span className="text-[10px] text-gray-500 font-bold uppercase">{completedSets.length} Séries</span>
                   </div>
                   <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                      {completedSets.map((s, j) => (
                         <div key={j} className="flex flex-col items-center justify-center bg-gray-950 border border-gray-800 py-2 px-1 rounded-xl">
                            <span className="text-xs font-black text-white">{s.weight}<span className="text-[9px] text-gray-500 font-normal">kg</span></span>
                            <span className="text-[10px] text-gray-400 font-medium">{s.reps} reps</span>
                         </div>
                      ))}
                   </div>
                </div>
               );
             })}
             {session.exercises.every(ex => ex.sets.filter(s => s.completed).length === 0) && (
               <p className="text-[10px] text-gray-600 italic text-center">Nenhuma série concluída.</p>
             )}
           </div>
        </div>
      )}
    </div>
  )
}

// Componente Wrapper para garantir que a key mude e resete o estado ao trocar de treino
const ActiveWorkoutWrapper = (props: any) => {
  const { id } = useParams();
  return <ActiveWorkout key={id} {...props} />;
};

const ActiveWorkout = ({ 
  prs, 
  templates, 
  exercises,
  onUpdateTemplates,
  onUpdateExercises,
  onSaveSession 
}: { 
  prs: PersonalRecord[], 
  templates: WorkoutTemplate[], 
  exercises: Exercise[],
  onUpdateTemplates: (t: WorkoutTemplate[]) => void,
  onUpdateExercises: (e: Exercise[]) => void,
  onSaveSession: (session: WorkoutSession) => void 
}) => {
  const { id: templateId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const template = templates.find(t => t.id === templateId);
  const searchParams = new URLSearchParams(location.search);
  const isResuming = searchParams.get('resume') === 'true';
  
  const DRAFT_KEY = `titanlift_draft_${templateId}`;
  const START_TIME_KEY = 'titanlift_active_start_time';
  const TIMER_RUNNING_KEY = 'titanlift_timer_is_running';
  const LAST_ACTIVE_IDX_KEY = `titanlift_last_idx_${templateId}`;
  
  const exerciseRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Carregamento inicial do estado (Rascunho ou Memória de Carga ou Padrão)
  const [activeExercises, setActiveExercises] = useState<ActiveExercise[]>(() => {
    try {
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft) {
        return JSON.parse(draft);
      }
    } catch(e) { console.error("Erro ao carregar rascunho", e); }
    
    return template?.exercises.map(exId => {
      try {
        const memoryKey = `titanlift_config_v2_${exId}`;
        const memory = localStorage.getItem(memoryKey);
        
        if (memory) {
          const config = JSON.parse(memory);
          return {
            exerciseId: exId,
            name: exercises.find(e => e.id === exId)?.name || 'Exercício',
            sets: config.sets.map((s: any) => ({ ...s, completed: false })),
            notes: config.notes || ''
          };
        }
      } catch {}

      return {
        exerciseId: exId,
        name: exercises.find(e => e.id === exId)?.name || 'Exercício',
        sets: Array(3).fill(null).map(() => ({ reps: 10, weight: 0, completed: false })),
        notes: ''
      };
    }) || [];
  });

  const [activeDuration, setActiveDuration] = useState("00:00:00");
  const [editingNoteIndex, setEditingNoteIndex] = useState<number | null>(null);
  const [focusedExerciseIdx, setFocusedExerciseIdx] = useState<number | null>(null);
  const [focusedSetKey, setFocusedSetKey] = useState<string | null>(null);
  const [aiTips, setAiTips] = useState<Record<number, { response?: AiTipResponse; loading: boolean }>>({});
  const [isSyncing, setIsSyncing] = useState(false);
  // NEW: State for celebration animation
  const [lastCompletedSet, setLastCompletedSet] = useState<string | null>(null);

  // MONITORAMENTO DE SALVAMENTO AUTOMÁTICO (Auto-save)
  useEffect(() => {
    setIsSyncing(true);
    const timeout = setTimeout(() => {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(activeExercises));
      setIsSyncing(false);
    }, 300);
    
    return () => clearTimeout(timeout);
  }, [activeExercises, DRAFT_KEY]);

  useEffect(() => {
    localStorage.setItem('titanlift_last_active_template', templateId || '');
    
    const interval = setInterval(() => {
      const isRunning = localStorage.getItem(TIMER_RUNNING_KEY) === 'true';
      const elapsedTimeKey = 'titanlift_active_elapsed_time';
      let totalMs = parseInt(localStorage.getItem(elapsedTimeKey) || '0');
      
      if (isRunning) {
        const startTime = localStorage.getItem(START_TIME_KEY);
        if (startTime) totalMs += Date.now() - parseInt(startTime);
      }
      setActiveDuration(formatDuration(totalMs));
    }, 200);

    if (isResuming) {
      const lastIdx = parseInt(localStorage.getItem(LAST_ACTIVE_IDX_KEY) || '0');
      
      // Tentativa robusta de rolagem com múltiplos timeouts para garantir que o DOM esteja pronto
      const attemptScroll = (delay: number) => {
        setTimeout(() => {
          if (exerciseRefs.current[lastIdx]) {
            setFocusedExerciseIdx(lastIdx);
            exerciseRefs.current[lastIdx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, delay);
      };
      
      attemptScroll(100);
      attemptScroll(400);
      attemptScroll(800);
    }

    return () => clearInterval(interval);
  }, [isResuming, templateId]);

  const [plateWeight, setPlateWeight] = useState<number | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showAddExerciseList, setShowAddExerciseList] = useState(false);
  const [isManageMode, setIsManageMode] = useState(false);
  const [editingExIndex, setEditingExIndex] = useState<number | null>(null);
  const [newExerciseName, setNewExerciseName] = useState("");

  const startSessionTimer = () => {
    if (localStorage.getItem(TIMER_RUNNING_KEY) !== 'true' && parseInt(localStorage.getItem('titanlift_active_elapsed_time') || '0') === 0) {
      localStorage.setItem(START_TIME_KEY, Date.now().toString());
      localStorage.setItem(TIMER_RUNNING_KEY, 'true');
    }
  };

  const totalCompletedSets = useMemo(() => activeExercises.reduce((acc, ex) => acc + ex.sets.filter(s => s.completed).length, 0), [activeExercises]);
  const totalSets = useMemo(() => activeExercises.reduce((acc, ex) => acc + ex.sets.length, 0), [activeExercises]);
  const overallProgress = totalSets > 0 ? (totalCompletedSets / totalSets) * 100 : 0;

  const handleAiTip = async (exIdx: number, exerciseName: string) => {
    setAiTips(prev => ({ ...prev, [exIdx]: { ...prev[exIdx], loading: true } }));
    triggerHaptic('light');
    const tipResponse = await getExerciseTip(exerciseName);
    setAiTips(prev => ({ ...prev, [exIdx]: { response: tipResponse, loading: false } }));
  };

  const persistExerciseConfig = (exerciseIdx: number) => {
    const ex = activeExercises[exerciseIdx];
    const memoryKey = `titanlift_config_v2_${ex.exerciseId}`;
    localStorage.setItem(memoryKey, JSON.stringify({
      sets: ex.sets.map(s => ({ weight: s.weight, reps: s.reps })),
      notes: ex.notes
    }));
  };

  const moveExercise = (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === activeExercises.length - 1)) return;
    
    const updated = [...activeExercises];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [updated[index], updated[targetIndex]] = [updated[targetIndex], updated[index]];
    
    setActiveExercises(updated);
    triggerHaptic('medium');
  };

  const removeSet = (exerciseIndex: number, setIndex: number) => {
    if (confirm("Remover esta série?")) {
      const updated = [...activeExercises];
      updated[exerciseIndex].sets.splice(setIndex, 1);
      setActiveExercises(updated);
      persistExerciseConfig(exerciseIndex);
      triggerHaptic('medium');
    }
  };

  const updateSet = (exerciseIndex: number, setIndex: number, field: keyof WorkoutSet, value: any) => {
    startSessionTimer();
    const updated = [...activeExercises];
    const oldValue = updated[exerciseIndex].sets[setIndex][field];
    updated[exerciseIndex].sets[setIndex] = { ...updated[exerciseIndex].sets[setIndex], [field]: value };
    
    // Salva o índice ativo a cada interação para garantir que 'retomar' funcione perfeitamente
    localStorage.setItem(LAST_ACTIVE_IDX_KEY, exerciseIndex.toString());
    
    // Se o usuário interage, vamos assumir foco nesse exercício sem rolar
    if (focusedExerciseIdx !== exerciseIndex) {
      setFocusedExerciseIdx(exerciseIndex);
    }

    if (field === 'completed' && value === true && oldValue === false) {
      const exId = updated[exerciseIndex].exerciseId;
      window.dispatchEvent(new CustomEvent('titanlift_start_rest', { detail: { exerciseId: exId } }));
      
      // NEW: Trigger animation state
      const setKey = `${exerciseIndex}-${setIndex}`;
      setLastCompletedSet(setKey);
      setTimeout(() => setLastCompletedSet(null), 1000); // Clear after animation

      triggerHaptic('medium');
      playTickSound();
    } else if (field === 'completed' && value === false) {
      triggerHaptic('light');
    }

    persistExerciseConfig(exerciseIndex);
    setActiveExercises(updated);
  };

  const updateNote = (exerciseIndex: number, value: string) => {
    const updated = [...activeExercises];
    updated[exerciseIndex].notes = value;
    localStorage.setItem(LAST_ACTIVE_IDX_KEY, exerciseIndex.toString());
    setActiveExercises(updated);
    persistExerciseConfig(exerciseIndex);
  };

  const addExerciseToPlan = (ex: Exercise) => {
    const memoryKey = `titanlift_config_v2_${ex.id}`;
    const memory = localStorage.getItem(memoryKey);
    let initialSets = Array(3).fill(null).map(() => ({ reps: 10, weight: 0, completed: false }));
    let initialNotes = '';

    if (memory) {
      try {
        const config = JSON.parse(memory);
        initialSets = config.sets.map((s: any) => ({ ...s, completed: false }));
        initialNotes = config.notes || '';
      } catch {}
    }

    setActiveExercises(prev => [...prev, {
      exerciseId: ex.id,
      name: ex.name,
      sets: initialSets,
      notes: initialNotes
    }]);

    if (templateId && templateId !== 'custom') {
      const updatedTemplates = templates.map(t => {
        if (t.id === templateId) {
          const newExercisesList = [...t.exercises];
          if (!newExercisesList.includes(ex.id)) newExercisesList.push(ex.id);
          return { ...t, exercises: newExercisesList };
        }
        return t;
      });
      onUpdateTemplates(updatedTemplates);
    }
    setShowAddExerciseList(false);
    triggerHaptic('light');
  };

  const handleCreateNewExercise = () => {
    if (!newExerciseName.trim()) return;
    const newEx: Exercise = {
      id: `custom-ex-${Date.now()}`,
      name: newExerciseName.trim(),
      category: 'Personalizado'
    };
    onUpdateExercises([...exercises, newEx]);
    addExerciseToPlan(newEx);
    setNewExerciseName("");
    setShowAddExerciseList(false);
  };

  const handleFinish = () => {
    const isRunning = localStorage.getItem(TIMER_RUNNING_KEY) === 'true';
    const elapsedBase = parseInt(localStorage.getItem('titanlift_active_elapsed_time') || '0');
    let finalMs = elapsedBase;
    if (isRunning) {
      const startTime = localStorage.getItem(START_TIME_KEY);
      if (startTime) finalMs += Date.now() - parseInt(startTime);
    }
    
    const session: WorkoutSession = {
      id: Date.now().toString(),
      templateId: templateId || 'custom',
      templateName: template?.name || 'Personalizado',
      date: new Date().toISOString(),
      exercises: activeExercises,
      durationMs: finalMs
    };
    
    onSaveSession(session);
    
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(LAST_ACTIVE_IDX_KEY);
    localStorage.removeItem('titanlift_last_active_template');
    
    triggerHaptic('success');
    navigate(`/result/${session.id}`);
  };

  if (!template) return <div className="p-10 text-center text-gray-500">Plano não encontrado</div>;

  return (
    <div className="p-4 pb-32 md:pl-28 pt-[max(1rem,env(safe-area-inset-top))] md:pt-10 max-w-4xl mx-auto">
      <div className="fixed top-12 left-0 right-0 z-[100] bg-gray-950/95 backdrop-blur-lg px-6 pt-[env(safe-area-inset-top)] pb-2.5 border-b border-gray-800 shadow-2xl md:left-20">
          <div className="max-w-4xl mx-auto">
            <div className="flex justify-between items-center mb-1.5">
               <span className="text-[8px] font-black text-indigo-400 uppercase tracking-widest flex items-center gap-1.5">
                 <Clock size={10} /> {activeDuration}
               </span>
               <div className="flex items-center gap-1.5">
                 {isSyncing ? (
                   <span className="text-[7px] font-black text-gray-500 uppercase flex items-center gap-1"><Loader2 size={7} className="animate-spin" /> Salvando</span>
                 ) : (
                   <span className="text-[7px] font-black text-emerald-500/50 uppercase flex items-center gap-1"><Cloud size={7} /> Salvo</span>
                 )}
                 <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">{Math.round(overallProgress)}%</span>
               </div>
            </div>
            <div className="w-full bg-gray-800 h-1 rounded-full overflow-hidden">
               <div className="h-full bg-indigo-500 transition-all duration-700 ease-in-out" style={{width: `${overallProgress}%`}} />
            </div>
          </div>
      </div>

      <div className="flex justify-between items-center mb-5 pt-32">
        <div className="flex items-center gap-1.5">
          <button onClick={() => setShowExitConfirm(true)} className="p-1.5 -ml-1 text-gray-500 hover:text-white transition-all"><ArrowLeft size={20} /></button>
          <h1 className="text-lg font-black truncate max-w-[160px]">{template.name}</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setIsManageMode(!isManageMode)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-black text-[10px] uppercase shadow-md transition-all border ${isManageMode ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-gray-800 text-gray-400 border-gray-700'}`}>
            <Settings2 size={14} /> <span className="hidden sm:inline">Ajustar</span>
          </button>
        </div>
      </div>

      <div className="space-y-3.5">
        {activeExercises.map((ex, exIdx) => {
          const isFocused = focusedExerciseIdx === exIdx;
          const tipData = aiTips[exIdx];

          return (
            <div 
              key={exIdx} 
              ref={el => { exerciseRefs.current[exIdx] = el; }}
              onClick={() => {
                setFocusedExerciseIdx(exIdx);
                localStorage.setItem(LAST_ACTIVE_IDX_KEY, exIdx.toString());
              }}
              className={`bg-gradient-to-br from-gray-900 to-slate-950 rounded-[1.8rem] p-3.5 border transition-all duration-300 shadow-xl relative overflow-hidden ${isFocused ? 'border-indigo-500/50 from-gray-900/95 to-slate-950/95' : 'border-gray-800'}`}
            >
              {isFocused && (
                <div className="absolute left-0 top-0 bottom-0 w-[1.5px] bg-indigo-500" />
              )}

              <div className="flex justify-between items-center mb-3.5 px-0.5">
                <div className="flex-1 flex items-center gap-1.5">
                  {editingExIndex === exIdx ? (
                    <div className="flex gap-1.5 w-full items-center">
                      <input 
                        className="bg-gray-800 border border-indigo-500 rounded-xl px-2.5 py-1.5 text-white font-bold outline-none flex-1 text-xs"
                        value={ex.name}
                        onChange={(e) => {
                          const updated = [...activeExercises];
                          updated[exIdx].name = e.target.value;
                          setActiveExercises(updated);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && setEditingExIndex(null)}
                        autoFocus
                      />
                      <button onClick={() => setEditingExIndex(null)} className="bg-emerald-600 text-white p-1.5 rounded-xl transition-all active:scale-90"><Check size={14} /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 w-full justify-between pr-1">
                      <h2 className={`text-[15px] font-black transition-colors ${isFocused ? 'text-indigo-400' : 'text-gray-100'}`}>{ex.name}</h2>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setEditingNoteIndex(editingNoteIndex === exIdx ? null : exIdx); triggerHaptic('light'); }} 
                          className={`p-2 rounded-xl transition-colors ${ex.notes ? 'text-indigo-400 bg-indigo-500/10' : 'text-gray-500 hover:text-white bg-gray-800/50 hover:bg-gray-800'}`}
                        >
                          <NotebookPen size={14} />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleAiTip(exIdx, ex.name); }} 
                          className={`flex items-center gap-1 px-3 py-2 rounded-xl transition-all text-[9px] font-black uppercase tracking-wider border shadow-sm active:scale-95 ${
                            tipData?.response 
                              ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' 
                              : 'text-gray-300 bg-gray-800 border-gray-700 hover:bg-gray-700'
                          }`}
                        >
                          {tipData?.loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} fill="currentColor" />}
                        </button>
                        
                        <div className="flex flex-col gap-0.5">
                          <button 
                            onClick={(e) => { e.stopPropagation(); moveExercise(exIdx, 'up'); }}
                            disabled={exIdx === 0}
                            className={`p-1 rounded-lg ${exIdx === 0 ? 'text-gray-700' : 'text-gray-500 hover:text-indigo-400 hover:bg-gray-800'}`}
                          >
                            <ChevronUp size={12} />
                          </button>
                          <button 
                            onClick={(e) => { e.stopPropagation(); moveExercise(exIdx, 'down'); }}
                            disabled={exIdx === activeExercises.length - 1}
                            className={`p-1 rounded-lg ${exIdx === activeExercises.length - 1 ? 'text-gray-700' : 'text-gray-500 hover:text-indigo-400 hover:bg-gray-800'}`}
                          >
                            <ChevronDown size={12} />
                          </button>
                        </div>

                        {isManageMode && (
                          <button onClick={() => setEditingExIndex(exIdx)} className="text-gray-400 bg-gray-800 hover:text-white p-2 rounded-xl hover:bg-gray-700"><Edit2 size={14} /></button>
                        )}
                        {isManageMode && (
                           <button onClick={() => { if (confirm("Remover exercício?")) { const updated = [...activeExercises]; updated.splice(exIdx, 1); setActiveExercises(updated); triggerHaptic('medium'); } }} className="bg-red-500/10 text-red-500 p-2 rounded-xl border border-red-500/20">
                             <Trash2 size={14} />
                           </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {tipData?.response?.text && (
                <div className="mb-4 animate-in slide-in-from-top-2 duration-300">
                  <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-3 flex flex-col gap-1.5">
                    <div className="flex gap-2">
                      <Lightbulb size={15} className="text-amber-400 shrink-0" />
                      <p className="text-[10px] leading-relaxed text-gray-300 font-medium italic">"{tipData.response.text}"</p>
                    </div>
                    {tipData.response.sources && tipData.response.sources.length > 0 && (
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5 pl-6">
                        {tipData.response.sources.map((src, i) => (
                          <a key={i} href={src.uri} target="_blank" rel="noopener noreferrer" className="text-[8px] text-indigo-400 hover:text-indigo-300 underline truncate max-w-[110px]">
                            {src.title || 'Ver fonte'}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {editingNoteIndex === exIdx && (
                <textarea 
                  className="w-full bg-gray-950 border border-gray-800 rounded-xl p-2.5 text-[10px] text-gray-300 mb-4 h-20 outline-none focus:ring-1 focus:ring-indigo-500" 
                  placeholder="Notas..." 
                  value={ex.notes} 
                  onChange={(e) => updateNote(exIdx, e.target.value)} 
                />
              )}
              
              <div className="mb-4"><RestTimer exerciseId={ex.exerciseId} /></div>
              
              <div className="space-y-1 mb-3.5">
                <div className="grid gap-1.5 [grid-template-columns:2.2rem_1fr_1fr_1.8rem_1.2rem] text-[7px] font-black text-gray-600 px-0.5 uppercase text-center items-center mb-1">
                  <span>Série</span><span>Carga (kg)</span><span>Reps</span><span>OK</span><span />
                </div>
                {ex.sets.map((set, setIdx) => {
                  const sKey = `${exIdx}-${setIdx}`;
                  const isSetFocused = focusedSetKey === sKey;
                  const isJustCompleted = lastCompletedSet === sKey;

                  return (
                    <div 
                      key={setIdx} 
                      className={`grid items-center gap-1.5 [grid-template-columns:2.2rem_1fr_1fr_1.8rem_1.2rem] p-0.5 rounded-xl transition-all border ${
                        set.completed ? 'bg-gray-950 border-emerald-500/40 opacity-70' : 'border-transparent'
                      } ${isSetFocused ? 'ring-2 ring-indigo-500/40 bg-gray-800/20' : ''}`}
                      onFocus={() => setFocusedSetKey(sKey)}
                      onBlur={() => setFocusedSetKey(null)}
                    >
                      <span className={`text-[10px] font-black transition-colors text-center ${set.completed ? 'text-gray-700' : 'text-gray-600'}`}>{setIdx + 1}</span>
                      <div className="relative">
                        <input 
                          type="number" inputMode="decimal" 
                          className={`w-full bg-gray-800 h-8 rounded-xl text-center font-bold border border-gray-800 text-[13px] outline-none focus:ring-1 focus:ring-indigo-500 ${set.completed ? 'text-gray-500 bg-gray-900' : 'text-white'}`} 
                          value={set.weight === 0 ? '' : set.weight} 
                          placeholder="kg" 
                          onChange={(e) => updateSet(exIdx, setIdx, 'weight', e.target.value === '' ? 0 : Number(e.target.value))} 
                        />
                        <button onClick={() => { setPlateWeight(Number(set.weight)); triggerHaptic('light'); }} className="absolute right-1 top-1/2 -translate-y-1/2 text-gray-600 hover:text-indigo-400"><Calculator size={10}/></button>
                      </div>
                      <select 
                        className={`w-full bg-gray-800 h-8 rounded-xl text-center font-bold border border-gray-800 text-[13px] appearance-none outline-none focus:ring-1 focus:ring-indigo-500 ${set.completed ? 'text-gray-500 bg-gray-900' : 'text-white'}`}
                        value={set.reps}
                        onChange={(e) => updateSet(exIdx, setIdx, 'reps', Number(e.target.value))}
                      >
                        {[...Array(31)].map((_, i) => <option key={i} value={i}>{i}</option>)}
                      </select>
                      
                      <button 
                         onClick={() => updateSet(exIdx, setIdx, 'completed', !set.completed)}
                         className={`w-full h-8 rounded-xl flex items-center justify-center transition-all active:scale-90 shadow-lg ${
                            set.completed ? 'bg-emerald-600 text-white shadow-emerald-600/20' : 'bg-gray-800 text-gray-600 hover:bg-gray-700'
                         }`}
                      >
                         <Check size={14} strokeWidth={4} />
                      </button>
                      
                      <div className="flex items-center justify-center relative">
                        {isJustCompleted && (
                           <div className="absolute z-10 animate-out fade-out zoom-out duration-1000 text-emerald-500 pointer-events-none">
                              <Sparkles size={24} fill="currentColor" />
                           </div>
                        )}
                        <button onClick={() => removeSet(exIdx, setIdx)} className="text-gray-600 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors">
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button onClick={() => { 
                const updated = [...activeExercises]; 
                updated[exIdx].sets.push({ weight: updated[exIdx].sets[updated[exIdx].sets.length-1]?.weight || 0, reps: 10, completed: false }); 
                setActiveExercises(updated); 
              }} className="w-full py-2 bg-gray-800/50 hover:bg-gray-800 text-gray-500 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all">
                <PlusSquare size={12} /> Adicionar Série
              </button>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 mt-6">
        <button onClick={() => setShowAddExerciseList(true)} className="bg-gray-800 border border-gray-700 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all hover:bg-gray-700 shadow-lg">
          <PlusCircle size={18} /> Adicionar Exercício
        </button>
        <button onClick={handleFinish} className="bg-indigo-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 active:scale-95 transition-all shadow-xl shadow-indigo-600/20 hover:bg-indigo-500">
          <Trophy size={18} /> Finalizar Treino
        </button>
      </div>

      {showAddExerciseList && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[200] flex flex-col p-6 animate-in slide-in-from-bottom-10 duration-200">
           <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-black text-white">Adicionar Exercício</h2>
              <button onClick={() => setShowAddExerciseList(false)} className="bg-gray-800 p-2 rounded-full text-white"><X size={20} /></button>
           </div>
           
           <div className="flex gap-2 mb-6">
              <input 
                placeholder="Nome do novo exercício..." 
                className="flex-1 bg-gray-900 border border-gray-800 rounded-2xl px-4 text-sm text-white outline-none focus:border-indigo-500 transition-colors"
                value={newExerciseName}
                onChange={e => setNewExerciseName(e.target.value)}
              />
              <button onClick={handleCreateNewExercise} className="bg-indigo-600 px-4 rounded-2xl text-white font-bold"><Plus size={20}/></button>
           </div>

           <div className="flex-1 overflow-y-auto space-y-2 pr-2 no-scrollbar">
              {exercises.map(ex => (
                 <button key={ex.id} onClick={() => addExerciseToPlan(ex)} className="w-full bg-gray-900 border border-gray-800 p-4 rounded-2xl text-left hover:border-indigo-500 transition-colors flex justify-between items-center group">
                    <span className="font-bold text-gray-300 group-hover:text-white">{ex.name}</span>
                    <PlusCircle size={18} className="text-gray-600 group-hover:text-indigo-500" />
                 </button>
              ))}
           </div>
        </div>
      )}

      {showExitConfirm && <ExitConfirmDialog onCancel={() => setShowExitConfirm(false)} onConfirm={() => { setShowExitConfirm(false); navigate('/'); }} />}
      {plateWeight !== null && <PlateCalculator weight={plateWeight} onClose={() => setPlateWeight(null)} />}
    </div>
  );
};

const History = ({ sessions }: { sessions: WorkoutSession[] }) => {
  return (
    <div className="p-6 pb-32 md:pl-28 md:pt-10 max-w-4xl mx-auto">
      <h1 className="text-3xl font-black mb-6 pt-4 text-white">Histórico</h1>
      {sessions.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          <HistoryIcon size={48} className="mx-auto mb-4 opacity-20" />
          <p>Nenhum treino registrado ainda.</p>
        </div>
      ) : (
        sessions.slice().reverse().map(session => (
          <HistoryItem key={session.id} session={session} />
        ))
      )}
    </div>
  );
};

const Result = ({ sessions }: { sessions: WorkoutSession[] }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  
  const session = sessions.find(s => s.id === id);

  if (!session) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-black">
        <Loader2 className="animate-spin text-indigo-500 mb-4" />
        <p className="text-gray-500">Carregando resultado...</p>
        <button onClick={() => navigate('/')} className="mt-4 text-indigo-400">Voltar</button>
      </div>
    );
  }

  const totalSets = session.exercises.reduce((acc, ex) => acc + ex.sets.filter(s => s.completed).length, 0);
  const totalWeightVolume = session.exercises.reduce((acc, ex) => 
    acc + ex.sets.filter(s => s.completed).reduce((v, s) => v + (s.weight * s.reps), 0), 0
  );

  return (
    <div className="min-h-screen bg-black p-6 pb-32 md:pl-28 md:pt-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8 relative">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-indigo-500/20 w-32 h-32 blur-3xl rounded-full" />
          <Trophy size={64} className="text-yellow-500 mx-auto mb-4 relative z-10 drop-shadow-[0_0_15px_rgba(234,179,8,0.5)]" />
          <h1 className="text-3xl font-black text-white mb-1">Treino Concluído!</h1>
          <p className="text-gray-400 text-sm">{new Date(session.date).toLocaleDateString()} • {formatDurationFull(session.durationMs)}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-8">
           <div className="bg-gray-900 border border-gray-800 p-4 rounded-3xl text-center">
              <p className="text-[10px] uppercase text-gray-500 font-black tracking-widest">Séries Totais</p>
              <p className="text-2xl font-black text-white">{totalSets}</p>
           </div>
           <div className="bg-gray-900 border border-gray-800 p-4 rounded-3xl text-center">
              <p className="text-[10px] uppercase text-gray-500 font-black tracking-widest">Volume (Carga)</p>
              <p className="text-2xl font-black text-indigo-400">{totalWeightVolume.toLocaleString('pt-BR')}<span className="text-xs text-gray-600">kg</span></p>
           </div>
        </div>

        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <TrendingUp size={18} className="text-indigo-500" /> Evolução do Dia
        </h2>

        <div className="space-y-3 mb-10">
          {session.exercises.map((ex, i) => {
            const completed = ex.sets.filter(s => s.completed);
            if (completed.length === 0) return null;

            return (
              <div key={i} className="bg-gray-900/50 border border-gray-800 rounded-2xl p-4">
                 <div className="flex justify-between items-center mb-3 pb-2 border-b border-gray-800/50">
                    <h3 className="font-bold text-gray-200">{ex.name}</h3>
                    <span className="text-[10px] font-black bg-gray-800 text-gray-400 px-2 py-0.5 rounded-lg">{completed.length} SÉRIES</span>
                 </div>
                 <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {completed.map((set, j) => (
                       <div key={j} className="flex flex-col items-center justify-center bg-black/40 border border-gray-800 rounded-xl py-2">
                          <span className="text-xs font-black text-white">{set.weight} <span className="text-[8px] text-gray-500 font-normal">kg</span></span>
                          <span className="text-[9px] text-gray-400">{set.reps} reps</span>
                       </div>
                    ))}
                 </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-3">
           <button onClick={() => navigate('/')} className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-indigo-600/20 active:scale-95 transition-all">
             Voltar ao Início
           </button>
           <button onClick={() => navigate('/history')} className="w-full bg-gray-800 text-gray-300 py-4 rounded-2xl font-black uppercase tracking-widest active:scale-95 transition-all">
             Ver Histórico Completo
           </button>
        </div>
      </div>
    </div>
  );
};

const Progress = ({ sessions }: { sessions: WorkoutSession[] }) => {
  const [selectedExercise, setSelectedExercise] = useState<string>('');

  const availableExercises = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach(s => s.exercises.forEach(e => {
        if(e.sets.some(k => k.completed)) set.add(e.name);
    }));
    return Array.from(set).sort();
  }, [sessions]);

  useEffect(() => {
    if (!selectedExercise && availableExercises.length > 0) {
      setSelectedExercise(availableExercises[0]);
    }
  }, [availableExercises]);

  const chartData = useMemo(() => {
     if(!selectedExercise) return [];
     const data = sessions
        .filter(s => s.exercises.some(e => e.name === selectedExercise))
        .map(s => {
            const ex = s.exercises.find(e => e.name === selectedExercise);
            // Calculate Max Estimated 1RM for the session
            const bestSet = ex?.sets
               .filter(k => k.completed && k.weight > 0)
               .reduce((max, curr) => {
                  const e1rm = curr.weight * (1 + curr.reps/30);
                  return e1rm > max.e1rm ? { ...curr, e1rm } : max;
               }, { e1rm: 0, weight: 0, reps: 0 });

            if (!bestSet || bestSet.e1rm === 0) return null;

            return {
                date: new Date(s.date),
                value: Math.round(bestSet.e1rm),
                rawWeight: bestSet.weight,
                reps: bestSet.reps
            };
        })
        .filter((d): d is NonNullable<typeof d> => d !== null)
        .sort((a,b) => a.date.getTime() - b.date.getTime());
      
      return data;
  }, [selectedExercise, sessions]);

  if (sessions.length === 0) {
    return (
      <div className="p-6 pb-32 md:pl-28 md:pt-10 max-w-4xl mx-auto flex flex-col items-center justify-center min-h-[60vh] text-center">
         <div className="bg-gray-800 p-6 rounded-full mb-6 opacity-50">
           <TrendingUp size={48} className="text-gray-400" />
         </div>
         <h2 className="text-xl font-black text-white mb-2">Sem dados suficientes</h2>
         <p className="text-gray-500 text-sm max-w-xs">Complete alguns treinos para visualizar sua evolução e gráficos de performance.</p>
         <Link to="/workouts" className="mt-8 bg-indigo-600 text-white px-6 py-3 rounded-2xl font-black uppercase text-xs tracking-widest">
            Começar Treino
         </Link>
      </div>
    );
  }

  const renderChart = () => {
    if (chartData.length < 2) return (
       <div className="h-64 flex items-center justify-center text-gray-500 text-xs italic bg-gray-900/30 rounded-3xl border border-gray-800">
          Dados insuficientes para gráfico (mínimo 2 treinos)
       </div>
    );

    const padding = 20;
    const width = 800;
    const height = 400;
    
    const minVal = Math.min(...chartData.map(d => d.value)) * 0.9;
    const maxVal = Math.max(...chartData.map(d => d.value)) * 1.1;
    const minDate = chartData[0].date.getTime();
    const maxDate = chartData[chartData.length - 1].date.getTime();

    const getX = (date: Date) => {
        const percentage = (date.getTime() - minDate) / (maxDate - minDate || 1);
        return padding + percentage * (width - 2 * padding);
    }

    const getY = (val: number) => {
        const percentage = (val - minVal) / (maxVal - minVal || 1);
        return height - (padding + percentage * (height - 2 * padding));
    }

    const points = chartData.map(d => `${getX(d.date)},${getY(d.value)}`).join(' ');

    return (
       <div className="relative w-full aspect-[2/1] bg-gray-900/50 rounded-3xl border border-gray-800 overflow-hidden shadow-inner">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
             {[0, 0.25, 0.5, 0.75, 1].map((p, i) => {
                const y = height - (padding + p * (height - 2 * padding));
                return <line key={i} x1="0" y1={y} x2={width} y2={y} stroke="#374151" strokeWidth="1" strokeDasharray="4 4" opacity="0.5" />
             })}
             <defs>
                <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                   <stop offset="0%" stopColor="#6366f1" stopOpacity="0.4" />
                   <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
                </linearGradient>
             </defs>
             <path 
               d={`M ${getX(chartData[0].date)} ${height} L ${points} L ${getX(chartData[chartData.length-1].date)} ${height} Z`} 
               fill="url(#chartGradient)" 
             />
             <polyline points={points} fill="none" stroke="#6366f1" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
             {chartData.map((d, i) => (
                <circle key={i} cx={getX(d.date)} cy={getY(d.value)} r="6" fill="#1f2937" stroke="#818cf8" strokeWidth="3" />
             ))}
          </svg>
          {chartData.map((d, i) => (
             <div 
               key={i} 
               className="absolute transform -translate-x-1/2 -translate-y-full mb-2 flex flex-col items-center pointer-events-none"
               style={{ left: `${(getX(d.date)/width)*100}%`, top: `${(getY(d.value)/height)*100}%` }}
             >
                <span className="bg-indigo-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded-md shadow-lg">{d.value}</span>
                <div className="w-px h-2 bg-indigo-500/50"></div>
             </div>
          ))}
       </div>
    );
  };

  const currentMax = Math.max(...chartData.map(d => d.value), 0);

  const filteredPrs = useMemo(() => {
    if (!prFilter) return prs;
    return prs.filter(pr => pr.exerciseName.toLowerCase().includes(prFilter.toLowerCase()));
  }, [prs, prFilter]);

  return (
    <div className="p-6 pb-32 md:pl-28 md:pt-10 max-w-4xl mx-auto">
       <h1 className="text-3xl font-black mb-6 pt-4 text-white">Sua Evolução</h1>
       
       {availableExercises.length > 0 ? (
          <>
             <div className="mb-8">
                <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest mb-2 block ml-1">Selecione o Exercício</label>
                <div className="relative">
                   <select 
                      value={selectedExercise} 
                      onChange={(e) => setSelectedExercise(e.target.value)}
                      className="w-full bg-gray-900 border border-gray-800 text-white p-4 rounded-2xl appearance-none font-bold text-sm outline-none focus:border-indigo-500 transition-colors"
                   >
                      {availableExercises.map(ex => <option key={ex} value={ex}>{ex}</option>)}
                   </select>
                   <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" size={18} />
                </div>
             </div>

             <div className="mb-8">
                <div className="flex justify-between items-end mb-4">
                   <h2 className="text-lg font-bold text-white flex items-center gap-2">
                      <TrendingUp className="text-indigo-500" size={20} />
                      Progresso de Carga (1RM Est.)
                   </h2>
                   <span className="text-[10px] text-gray-500 bg-gray-800 px-2 py-1 rounded-lg uppercase font-black tracking-widest">Últimos {chartData.length} treinos</span>
                </div>
                {renderChart()}
             </div>

             <div className="grid grid-cols-2 gap-4 mb-10">
                <div className="bg-gray-900 border border-gray-800 p-5 rounded-3xl relative overflow-hidden group">
                   <div className="absolute right-0 top-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                      <Trophy size={60} className="text-yellow-500" />
                   </div>
                   <p className="text-gray-500 text-[9px] font-black uppercase tracking-widest mb-1">Recorde Estimado</p>
                   <p className="text-3xl font-black text-white">{currentMax} <span className="text-sm text-gray-600">kg</span></p>
                </div>
                <div className="bg-gray-900 border border-gray-800 p-5 rounded-3xl relative overflow-hidden group">
                   <div className="absolute right-0 top-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                      <HistoryIcon size={60} className="text-indigo-500" />
                   </div>
                   <p className="text-gray-500 text-[9px] font-black uppercase tracking-widest mb-1">Treinos Realizados</p>
                   <p className="text-3xl font-black text-white">{chartData.length}</p>
                </div>
             </div>

             <div className="mb-8">
                <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
                  <Trophy className="text-yellow-500" size={20} />
                  Recordes Pessoais (PRs)
                </h2>
                
                <div className="mb-4">
                  <input 
                    type="text" 
                    placeholder="Filtrar exercício..." 
                    value={prFilter}
                    onChange={(e) => setPrFilter(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-800 text-white p-3 rounded-xl text-sm outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-3">
                  {filteredPrs.length > 0 ? (
                    filteredPrs.map((pr) => (
                      <div key={pr.exerciseName} className="bg-gray-900/50 border border-gray-800 p-4 rounded-2xl flex justify-between items-center">
                        <div>
                          <p className="font-bold text-white text-sm mb-1">{pr.exerciseName}</p>
                          <p className="text-[10px] text-gray-500 uppercase tracking-widest">
                            {new Date(pr.date).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xl font-black text-indigo-400">{pr.weight} <span className="text-xs text-gray-500">kg</span></p>
                          <p className="text-[10px] text-gray-400 font-bold">{pr.reps} reps</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-gray-500 text-sm italic">
                      Nenhum recorde encontrado.
                    </div>
                  )}
                </div>
             </div>
          </>
       ) : (
          <div className="text-center py-20">
             <p className="text-gray-500">Nenhum dado de exercício encontrado.</p>
          </div>
       )}
    </div>
  );
}

const App = () => {
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [prs, setPrs] = useState<PersonalRecord[]>([]);
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);

  // Load initial data from DB
  useEffect(() => {
    const loadData = async () => {
      try {
        const [s, t, e] = await Promise.all([
          db.getAllSessions(),
          db.getAllTemplates(),
          db.getAllExercises()
        ]);
        setSessions(s);
        setTemplates(t);
        setExercises(e);
      } catch (err) {
        console.error("Failed to load DB data", err);
        setDataLoadError((err as Error).message || "Unknown error loading data");
      }
    };
    loadData();
  }, []);

  if (dataLoadError) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center animate-in fade-in">
        <ShieldCheck size={64} className="text-red-500 mb-4" />
        <h1 className="text-2xl font-bold mb-2">Erro ao Carregar Dados</h1>
        <p className="text-gray-400 mb-6 max-w-md">
          Ocorreu um problema ao acessar seu banco de dados local. Isso pode acontecer se a chave de criptografia foi perdida ou se o arquivo foi corrompido.
        </p>
        <div className="bg-red-900/20 border border-red-500/50 p-4 rounded-lg mb-8 text-sm text-red-200 font-mono break-all">
          {dataLoadError}
        </div>
        <div className="flex flex-col gap-3 w-full max-w-xs">
          <button 
            onClick={() => window.location.reload()} 
            className="bg-white text-black py-3 rounded-xl font-bold hover:bg-gray-200 transition-colors"
          >
            Tentar Novamente
          </button>
          <button 
            onClick={async () => {
              if (confirm("ATENÇÃO: Isso irá apagar todos os seus dados locais e iniciar um novo banco de dados. Tem certeza?")) {
                // Clear IDB
                const req = indexedDB.deleteDatabase('TitanLiftSQLiteStorage');
                req.onsuccess = () => window.location.reload();
              }
            }}
            className="bg-red-600 text-white py-3 rounded-xl font-bold hover:bg-red-700 transition-colors"
          >
            Resetar Banco de Dados (Perigo)
          </button>
        </div>
      </div>
    );
  }

  // Calculate PRs whenever sessions change
  useEffect(() => {
    const newPrs: PersonalRecord[] = [];
    const prMap = new Map<string, PersonalRecord>();

    sessions.forEach(session => {
      session.exercises.forEach(ex => {
        ex.sets.forEach(set => {
          if (set.completed && set.weight > 0) {
            const existing = prMap.get(ex.name);
            if (!existing || set.weight > existing.weight) {
              prMap.set(ex.name, {
                exerciseId: ex.exerciseId,
                exerciseName: ex.name,
                weight: set.weight,
                reps: set.reps,
                date: session.date
              });
            }
          }
        });
      });
    });
    
    setPrs(Array.from(prMap.values()).sort((a, b) => a.exerciseName.localeCompare(b.exerciseName)));
  }, [sessions]);

  const handleSaveSession = async (session: WorkoutSession) => {
    await db.saveSession(session);
    setSessions(prev => [session, ...prev]);
  };
  
  const handleUpdateTemplates = async (newTemplates: WorkoutTemplate[]) => {
    // Only save the changed templates? 
    // For simplicity in this state-sync pattern, we overwrite for now, 
    // but in a real app we'd optimize to only save changed items.
    // However, since we don't know exactly which one changed without diffing,
    // and array size is small, we iterate.
    for (const t of newTemplates) {
      await db.saveTemplate(t);
    }
    setTemplates(newTemplates);
  }

  const handleUpdateExercises = async (newExercises: Exercise[]) => {
    for (const e of newExercises) {
      await db.saveExercise(e);
    }
    setExercises(newExercises);
  }

  return (
    <Router>
      <BackButtonHandler />
      {/* ANTI-TAMPER: Disable Context Menu */}
      <div onContextMenu={(e) => e.preventDefault()}>
        <Routes>
          <Route path="/" element={<Home prs={prs} sessions={sessions} templates={templates} />} />
          <Route path="/workouts" element={<WorkoutList templates={templates} onUpdateTemplates={handleUpdateTemplates} exercises={exercises} onUpdateExercises={handleUpdateExercises} />} />
          <Route path="/scan" element={<ScanWorkout onAddTemplate={async (t) => { await db.saveTemplate(t); setTemplates([t, ...templates]); }} exercisesList={exercises} onAddExercises={handleUpdateExercises} />} />
          <Route path="/circuit" element={<CircuitMode availableExercises={exercises} />} />
          <Route path="/active/:id" element={<ActiveWorkoutWrapper prs={prs} templates={templates} exercises={exercises} onUpdateTemplates={handleUpdateTemplates} onUpdateExercises={handleUpdateExercises} onSaveSession={handleSaveSession} />} />
          <Route path="/history" element={<History sessions={sessions} />} />
          <Route path="/result/:id" element={<Result sessions={sessions} />} />
          <Route path="/progress" element={<Progress sessions={sessions} prs={prs} />} />
        </Routes>
      </div>
      <Navbar />
    </Router>
  );
};

export default App;