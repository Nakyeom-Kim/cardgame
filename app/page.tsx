"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Heart, Droplets, Leaf, Zap, Grape, Apple, Flower2, Settings, HelpCircle,
  Timer, CheckCircle2, ArrowRight, Sprout, Puzzle
} from "lucide-react";
import _ from "lodash";

type GameState = "START" | "PLAYING" | "PAUSED" | "FINISHED";

type Card = {
  id: number;
  icon: any;
  color: string;
  isFlipped: boolean;
  isMatched: boolean;
};

const ICONS = [
  { icon: Heart, color: "text-red-500" },
  { icon: Droplets, color: "text-blue-500" },
  { icon: Leaf, color: "text-orange-500" },
  { icon: Flower2, color: "text-purple-500" },
  { icon: Grape, color: "text-blue-700" },
  { icon: Zap, color: "text-yellow-500" },
  { icon: Apple, color: "text-red-600" },
  { icon: Sprout, color: "text-emerald-500" }
];

const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFg1S2q0DvZc5fXybVMqoy8LQNBxjaHuAR2E0waasEKEaSTy8mWLlaatX4WMeVst9J/exec"; // 최종 배포 URL

const formatTime = (s: number) =>
  `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

export default function Home() {
  const [gameState, setGameState] = useState<GameState>("START");
  const [userName, setUserName] = useState("");
  const [cards, setCards] = useState<Card[]>([]);
  const [flippedCards, setFlippedCards] = useState<number[]>([]);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [leaderboard, setLeaderboard] = useState<any[]>([]); // 랭킹 상태 추가
  const [isLoadingRanking, setIsLoadingRanking] = useState(false);
  const timerRef = useRef<any>(null);
  const isProcessingRef = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem("pomum_highscore");
    if (saved) setHighScore(parseInt(saved, 10));
  }, []);

  const initializeGame = useCallback(() => {
    const pairedIcons = [...ICONS, ...ICONS];
    const shuffled = _.shuffle(pairedIcons);
    setCards(shuffled.map((item: any, idx: number) => ({
      id: idx,
      icon: item.icon,
      color: item.color,
      isFlipped: false,
      isMatched: false,
    })));
    setFlippedCards([]);
    setLeaderboard([]); // 랭킹 초기화
    setElapsedTime(0);
    setScore(0);
    isProcessingRef.current = false;
  }, []);

  const startGame = () => {
    if (userName.trim()) {
      initializeGame();
      setGameState("PLAYING");
    }
  };

  const handlePause = () => setGameState("PAUSED");
  const handleResume = () => setGameState("PLAYING");
  const handleRestart = () => {
    initializeGame();
    setGameState("PLAYING");
  };
  const handleGoHome = () => {
    setGameState("START");
    setCards([]);
    setElapsedTime(0);
    setScore(0);
  };

  useEffect(() => {
    if (gameState === "PLAYING") {
      timerRef.current = setInterval(() => setElapsedTime(prev => prev + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [gameState]);

  const handleCardClick = (id: number) => {
    if (gameState !== "PLAYING" || flippedCards.length === 2) return;
    const card = cards.find(c => c.id === id);
    if (!card || card.isFlipped || card.isMatched) return;

    const newCards = cards.map(c => c.id === id ? { ...c, isFlipped: true } : c);
    setCards(newCards);
    const newFlipped = [...flippedCards, id];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      const [fId, sId] = newFlipped;
      const fCard = cards.find(c => c.id === fId)!;
      const sCard = cards.find(c => c.id === sId)!;

      if (fCard.icon === sCard.icon) {
        setTimeout(() => {
          setCards(prev => prev.map(c => c.id === fId || c.id === sId ? { ...c, isMatched: true } : c));
          setScore(prev => prev + 150);
          setFlippedCards([]);
        }, 600);
      } else {
        setTimeout(() => {
          setCards(prev => prev.map(c => c.id === fId || c.id === sId ? { ...c, isFlipped: false } : c));
          setScore(prev => Math.max(0, prev - 10));
          setFlippedCards([]);
        }, 800);
      }
    }
  };

  useEffect(() => {
    // 게임 진행 중 모든 카드가 맞춰졌을 때 1회만 실행
    if (gameState === "PLAYING" && cards.length > 0 && cards.every(c => c.isMatched) && !isProcessingRef.current) {
      isProcessingRef.current = true;
      setGameState("FINISHED");

      const finishTimeStr = formatTime(elapsedTime);
      const timeBonus = Math.max(0, 1000 - elapsedTime * 5);
      const finalScore = score + timeBonus;

      // 구글 시트에 데이터 저장 및 랭킹 수집 (에러 핸들링 강화)
      if (SCRIPT_URL) {
        // 1. 데이터 저장 (POST)
        fetch(SCRIPT_URL, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ name: userName, finishtime: finishTimeStr, score: finalScore }),
        }).catch(e => console.warn("Google Sheet Save Warning:", e));

        // 2. 랭킹 데이터 수집 (GET)
        setIsLoadingRanking(true);
        setTimeout(async () => {
          try {
            const res = await fetch(`${SCRIPT_URL}?t=${Date.now()}`, { 
              method: "GET", 
              cache: "no-store",
            });
            if (!res.ok) throw new Error("Rank response not ok");
            const data = await res.json();
            
            if (Array.isArray(data)) {
              const sorted = data
                .map(item => ({ 
                  ...item, 
                  // finshtime(오타) 대응 및 문자열 안전 처리
                  time: String(item.finishtime || item.finshtime || "99:59")
                }))
                // 시간이 빠른(작은) 순으로 정렬
                .sort((a, b) => a.time.localeCompare(b.time));
              setLeaderboard(sorted.slice(0, 3));
            }
          } catch (e) {
            console.error("Leaderboard Error:", e);
          } finally {
            setIsLoadingRanking(false);
          }
        }, 1500);
      }

      // 점수 업데이트 (High Score 체크 포함)
      setScore(finalScore);
      const saved = parseInt(localStorage.getItem("pomum_highscore") || "0", 10);
      if (finalScore > saved) {
        setHighScore(finalScore);
        localStorage.setItem("pomum_highscore", finalScore.toString());
      }
    }
    
    // 게임 리셋 시 상태 초기화
    if (gameState === "START") {
      isProcessingRef.current = false;
    }
  }, [cards, gameState, userName, score, elapsedTime]); // 의존성 배열을 안정적으로 유지하여 경고 해결

  // formatTime function moved to top

  if (gameState === "START") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 bg-[#f8faff] animate-slide-up">
        <div className="mb-12 flex items-center gap-2">
          <div className="w-12 h-12 bg-[#306ef4] rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200">
            <Droplets className="text-white" size={28} />
          </div>
          <span className="text-4xl font-black text-[#1a1e2e]">Pomum</span>
        </div>
        <div className="w-full max-w-sm rounded-[2.5rem] bg-white p-10 text-center shadow-xl border border-[#eff2fb]">
          <h1 className="mb-6 text-2xl font-bold text-[#1a1e2e]">Welcome Back!</h1>
          <input type="text" placeholder="Type your name..." value={userName} onChange={e => setUserName(e.target.value)}
            className="w-full rounded-2xl bg-[#f8faff] p-5 text-center text-lg font-bold border-2 border-transparent focus:border-[#306ef4]/30 focus:bg-white outline-none mb-8" />
          <button onClick={startGame} className="pomum-button-primary w-full py-5 text-lg font-bold disabled:opacity-30" disabled={!userName.trim()}>Play Game</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#fdfdff] pb-32 animate-slide-up overflow-hidden">
      <header className="flex w-full items-center justify-between p-8 pt-10">
        <span className="text-2xl font-black text-[#1a1e2e]">Pomum</span>
        <div className="flex gap-4">
          <Settings className="text-[#8e96af]" size={22} /><HelpCircle className="text-[#8e96af]" size={22} />
        </div>
      </header>

      <div className="mb-10 flex w-full max-w-xl items-center justify-center gap-4 px-6 h-24 shrink-0">
        <div className="bg-[#eff2ff] rounded-[1.2rem] sm:rounded-[1.5rem] p-2 sm:p-4 flex flex-col items-center justify-center w-24 sm:w-32 h-full shadow-sm border border-white">
          <span className="text-[7px] sm:text-[8px] font-black text-indigo-400 uppercase tracking-widest mb-0.5 sm:mb-1 select-none">SCORE</span>
          <span className="text-xl sm:text-2xl font-bold text-[#306ef4] tabular-nums">{score.toLocaleString()}</span>
        </div>
        <div className="bg-white rounded-[1.5rem] sm:rounded-[2rem] flex items-center justify-center gap-2 sm:gap-3 w-32 sm:w-40 h-full shadow-2xl shadow-blue-100/60 border border-[#f0f4ff]">
          <Timer className="text-[#306ef4]" size={18} strokeWidth={3} />
          <span className="text-xl sm:text-2xl font-bold text-[#202540] tabular-nums">{formatTime(elapsedTime)}</span>
        </div>
        <div className="bg-[#f4f7ff] rounded-[1.2rem] sm:rounded-[1.5rem] p-2 sm:p-4 flex flex-col items-center justify-center w-24 sm:w-32 h-full shadow-sm border border-white">
          <span className="text-[7px] sm:text-[8px] font-black text-[#8e96af] uppercase tracking-widest mb-0.5 sm:mb-1 select-none">HIGH SCORE</span>
          <span className="text-xl sm:text-2xl font-bold text-[#202540] tabular-nums">{highScore.toLocaleString()}</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:gap-4 w-[min(90vw,480px)] aspect-square perspective-1000">
        {cards.map(card => (
          <div key={card.id} onClick={() => handleCardClick(card.id)} className="relative cursor-pointer group">
            <div className={`card-inner relative w-full h-full preserve-3d ${card.isFlipped || card.isMatched ? "rotate-y-180" : ""}`}>
              <div className="absolute inset-0 w-full h-full rounded-[1.2rem] bg-white backface-hidden flex items-center justify-center shadow-sm border border-[#f1f4fb]">
                <div className="w-3 h-3 rounded-full bg-[#f8faff]" />
              </div>
              <div className={`absolute inset-0 w-full h-full rounded-[1.2rem] backface-hidden rotate-y-180 flex items-center justify-center shadow-lg ${card.isMatched ? "bg-white border-2 border-[#eff4ff]" : "bg-gradient-to-br from-[#306ef4] to-[#67a1ff]"}`}>
                <card.icon size={32} strokeWidth={2.5} className={card.isMatched ? card.color : "text-white"} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-12 flex gap-4 w-full max-w-xs px-6">
        <button onClick={handleRestart} className="pomum-button-secondary flex-1 py-4 text-sm font-bold bg-white">Restart</button>
        <button onClick={handlePause} className="pomum-button-primary flex-1 py-4 text-sm font-bold">Stop</button>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 h-24 bg-white border-t border-[#f1f4fb] flex items-center justify-around z-40 px-10">
        <div className="flex flex-col items-center gap-1 text-[#306ef4] cursor-pointer"><Puzzle size={22} strokeWidth={3} /><span className="text-[10px] font-black tracking-widest uppercase">PLAY</span></div>
        <div className="flex flex-col items-center gap-1 text-[#c0c6d9] cursor-pointer"><Sprout size={22} strokeWidth={2.5} /><span className="text-[10px] font-black tracking-widest uppercase">GARDEN</span></div>
        <div className="flex flex-col items-center gap-1 text-[#c0c6d9] cursor-pointer"><div className="flex gap-0.5 items-end h-5"><div className="w-1.5 h-2 bg-current rounded-sm" /><div className="w-1.5 h-4 bg-current rounded-sm" /><div className="w-1.5 h-3 bg-current rounded-sm" /></div><span className="text-[10px] font-black tracking-widest uppercase">STATS</span></div>
      </nav>

      {gameState === "PAUSED" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#202540]/20 backdrop-blur-md animate-slide-up"><div className="w-full max-w-sm rounded-[2.5rem] bg-white p-12 text-center shadow-2xl"><h2 className="mb-8 text-3xl font-black">Game Paused</h2><button onClick={handleResume} className="pomum-button-primary w-full py-5 text-lg">Resume Session</button></div></div>
      )}

      {gameState === "FINISHED" && (
        <div className="fixed inset-0 z-50 bg-[#fdfdff] overflow-y-auto animate-slide-up">
          <div className="flex min-h-screen flex-col items-center justify-center p-6 py-12">
            <div className="w-full max-w-md text-center">
            <div className="mx-auto mb-4 w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg"><div className="w-12 h-12 bg-[#306ef4] rounded-full flex items-center justify-center"><CheckCircle2 className="text-white" size={24} /></div></div>
            <h2 className="mb-1 text-2xl sm:text-4xl font-black text-[#306ef4]">Mission Complete!</h2>
            <p className="mb-6 text-sm sm:text-lg font-medium text-[#8e96af]">You&apos;ve successfully finished your session.</p>
            <div className="bg-[#f5f8ff] rounded-[2rem] p-6 sm:p-8 mb-4">
              <span className="text-[10px] font-black text-[#8e96af] block mb-1 uppercase tracking-widest">TOTAL SCORE</span>
              <span className="text-4xl sm:text-6xl font-bold text-[#306ef4] tabular-nums">{score.toLocaleString()}</span>
              <div className="mt-1 text-xs sm:text-sm font-bold text-[#8e96af]">Clear Time: {formatTime(elapsedTime)}</div>
            </div>
            {/* Global TOP 3 Leaderboard Widget */}
            <div className="mb-6 p-4 sm:p-6 bg-[#f0f4ff]/50 rounded-[2.5rem] border border-blue-100/50 backdrop-blur-sm animate-slide-up">
              <div className="flex items-center justify-center gap-2 mb-4 text-[#306ef4]">
                <Puzzle size={16} strokeWidth={3} />
                <span className="font-black text-[9px] tracking-widest uppercase">Global TOP 3</span>
              </div>

              {/* Ranking logic refactored for clarity and to fix syntax issues */}
              {(() => {
                if (isLoadingRanking) {
                  return (
                    <div className="py-8 text-center text-[#8e96af] text-xs font-bold animate-pulse">
                      🏆 실시간 순위 수집 중...
                    </div>
                  );
                }
                if (Array.isArray(leaderboard) && leaderboard.length > 0) {
                  return (
                    <div className="space-y-2">
                      {leaderboard.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between bg-white/80 p-4 rounded-2xl border border-white shadow-sm transition-all hover:scale-[1.01]">
                          <div className="flex items-center gap-3">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black text-white shadow-md ${idx === 0 ? 'bg-yellow-400' : idx === 1 ? 'bg-slate-300' : 'bg-orange-300'}`}>
                              {idx + 1}
                            </div>
                            <span className="font-bold text-[#1a1c2d] text-sm">{item.name}</span>
                          </div>
                          <div className="text-sm font-bold text-[#306ef4] tabular-nums">
                            {item.time || item.finishtime || item.finshtime}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }
                return (
                  <div className="py-8 text-center text-[#8e96af] text-xs font-bold">
                    기록이 없거나 불러올 수 없습니다.
                  </div>
                );
              })()}
            </div>

            <button onClick={handleGoHome} className="pomum-button-primary w-full py-5 text-md font-bold flex items-center justify-center gap-2">Return to Home <ArrowRight size={18} /></button>
          </div>
        </div>
      </div>
    )}
  </div>
);
}
