/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Scissors, 
  Hand, 
  Circle, 
  RotateCcw, 
  Trophy, 
  User, 
  Monitor,
  Zap,
  Volume2,
  VolumeX
} from 'lucide-react';

// --- Types & Constants ---

type Choice = 'rock' | 'paper' | 'scissors';
type GameResult = 'win' | 'lose' | 'draw' | null;
type ScoringMode = 'firstTo5' | 'continuous';
type GameStatus = 'playing' | 'finished';

const CHOICES: Choice[] = ['rock', 'paper', 'scissors'];

const WIN_MAP: Record<Choice, Choice> = {
  rock: 'scissors',
  paper: 'rock',
  scissors: 'paper',
};

const CHOICE_ICONS = {
  rock: <Circle className="w-12 h-12 md:w-16 md:h-16" />,
  paper: <Hand className="w-12 h-12 md:w-16 md:h-16" />,
  scissors: <Scissors className="w-12 h-12 md:w-16 md:h-16" />,
};

const CHOICE_COLORS = {
  rock: 'text-blue-400',
  paper: 'text-emerald-400',
  scissors: 'text-rose-400',
};

const BATTLE_STEPS = 3; // Number of shakes

// --- Audio Helper ---

const playSound = (type: 'click' | 'battle' | 'win' | 'lose' | 'draw', muted: boolean) => {
  if (muted) return;
  
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.connect(gain);
  gain.connect(ctx.destination);
  
  const now = ctx.currentTime;
  
  switch (type) {
    case 'click':
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
      break;
    case 'battle':
      osc.type = 'square';
      osc.frequency.setValueAtTime(110, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
      break;
    case 'win':
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.3);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
      break;
    case 'lose':
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.5);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
      break;
    case 'draw':
      osc.type = 'sine';
      osc.frequency.setValueAtTime(330, now);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
      break;
  }
};

// --- Components ---

export default function App() {
  const [playerScore, setPlayerScore] = useState(() => {
    const saved = localStorage.getItem('rps-player-score');
    return saved ? parseInt(saved, 10) : 0;
  });
  const [computerScore, setComputerScore] = useState(() => {
    const saved = localStorage.getItem('rps-computer-score');
    return saved ? parseInt(saved, 10) : 0;
  });
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [scoringMode, setScoringMode] = useState<ScoringMode>(() => {
    const saved = localStorage.getItem('rps-scoring-mode');
    return (saved as ScoringMode) || 'continuous';
  });
  const [gameStatus, setGameStatus] = useState<GameStatus>('playing');
  const [playerHistory, setPlayerHistory] = useState<Choice[]>([]);
  const [playerChoice, setPlayerChoice] = useState<Choice | null>(null);
  const [computerChoice, setComputerChoice] = useState<Choice | null>(null);
  const [isBattling, setIsBattling] = useState(false);
  const [result, setResult] = useState<GameResult>(null);
  const [muted, setMuted] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    localStorage.setItem('rps-player-score', playerScore.toString());
    localStorage.setItem('rps-computer-score', computerScore.toString());
    localStorage.setItem('rps-scoring-mode', scoringMode);
  }, [playerScore, computerScore, scoringMode]);

  const getComputerChoice = (playerMove: Choice): Choice => {
    if (difficulty === 'easy') {
      return CHOICES[Math.floor(Math.random() * CHOICES.length)];
    }

    if (difficulty === 'medium') {
      // 50% chance to counter player's previous move if it exists
      if (playerHistory.length > 0 && Math.random() > 0.5) {
        const lastMove = playerHistory[playerHistory.length - 1];
        // What beats last move?
        if (lastMove === 'rock') return 'paper';
        if (lastMove === 'paper') return 'scissors';
        return 'rock';
      }
      return CHOICES[Math.floor(Math.random() * CHOICES.length)];
    }

    // Hard mode: Prediction based on frequency
    if (playerHistory.length > 3) {
      const counts = playerHistory.reduce((acc, move) => {
        acc[move] = (acc[move] || 0) + 1;
        return acc;
      }, { rock: 0, paper: 0, scissors: 0 } as Record<Choice, number>);

      const predictedMove = (Object.keys(counts) as Choice[]).reduce((a, b) => 
        counts[a] > counts[b] ? a : b
      );

      // Computer plays move that beats the predicted move
      if (predictedMove === 'rock') return 'paper';
      if (predictedMove === 'paper') return 'scissors';
      return 'rock';
    }

    return CHOICES[Math.floor(Math.random() * CHOICES.length)];
  };

  const determineWinner = (player: Choice, computer: Choice): GameResult => {
    if (player === computer) return 'draw';
    if (WIN_MAP[player] === computer) return 'win';
    return 'lose';
  };

  const handleChoice = (choice: Choice) => {
    if (isBattling || gameStatus === 'finished') return;
    
    playSound('click', muted);
    setPlayerChoice(choice);
    setIsBattling(true);
    setResult(null);
    setComputerChoice(null);

    // Sequence: 3 shakes, then reveal
    let count = 0;
    const interval = setInterval(() => {
      playSound('battle', muted);
      count++;
      if (count >= BATTLE_STEPS) {
        clearInterval(interval);
        const comp = getComputerChoice(choice);
        setComputerChoice(comp);
        const gameResult = determineWinner(choice, comp);
        setResult(gameResult);
        setIsBattling(false);
        setPlayerHistory(prev => [...prev, choice].slice(-20)); // Keep last 20 moves
        
        let newPlayerScore = playerScore;
        let newComputerScore = computerScore;

        if (gameResult === 'win') {
          newPlayerScore = playerScore + 1;
          setPlayerScore(newPlayerScore);
          playSound('win', muted);
          setShowConfetti(true);
          setTimeout(() => setShowConfetti(false), 2000);
        } else if (gameResult === 'lose') {
          newComputerScore = computerScore + 1;
          setComputerScore(newComputerScore);
          playSound('lose', muted);
        } else {
          playSound('draw', muted);
        }

        // Check for end of game in 'first to 5' mode
        if (scoringMode === 'firstTo5') {
          if (newPlayerScore === 5 || newComputerScore === 5) {
            setGameStatus('finished');
          }
        }
      }
    }, 400); // Shake speed
  };

  const resetGame = () => {
    playSound('click', muted);
    setPlayerScore(0);
    setComputerScore(0);
    setPlayerChoice(null);
    setComputerChoice(null);
    setResult(null);
    setGameStatus('playing');
    setPlayerHistory([]);
    localStorage.removeItem('rps-player-score');
    localStorage.removeItem('rps-computer-score');
  };

  return (
    <div className="min-h-screen bg-[#050510] text-white font-sans relative overflow-hidden flex flex-col items-center select-none selection:bg-cyan-500/30">
      {/* Background Ambient Glows */}
      <div className="absolute top-[-100px] left-[-100px] w-[400px] h-[400px] bg-cyan-500/20 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-100px] right-[-100px] w-[400px] h-[400px] bg-fuchsia-500/20 rounded-full blur-[120px] pointer-events-none"></div>

      <main className="relative z-10 w-full max-w-6xl mx-auto h-screen flex flex-col items-center justify-between p-8">
        
        {/* Header: Scoreboard */}
        <div className="w-full flex justify-between items-center z-10">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-[0.4em] text-cyan-400 font-bold mb-1">Neon Series v1.0</span>
            <h1 className="text-4xl font-black italic tracking-tighter">CLASH <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-fuchsia-500">PRO</span></h1>
          </div>
          
          <div className="flex gap-6 items-center">
            <ScoreCard 
              label="Player" 
              score={playerScore} 
              active={result === 'win'}
              colorClass="text-cyan-400"
            />
            <div className="text-2xl font-black text-white/10">VS</div>
            <ScoreCard 
              label="CPU" 
              score={computerScore} 
              active={result === 'lose'}
              colorClass="text-fuchsia-400"
            />
          </div>

          <button 
            onClick={resetGame}
            className="h-12 w-12 rounded-full border border-white/20 flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>

        {/* Main Battle Arena */}
        <div className="relative flex-1 w-full flex items-center justify-center gap-12 md:gap-20">
          {/* Decorative \"VS\" Background */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
            <span className="text-[200px] md:text-[280px] font-black text-white/[0.02] italic select-none uppercase tracking-tighter">Battle</span>
          </div>

          {/* Stalemate Overlay */}
          <AnimatePresence>
            {result === 'draw' && !isBattling && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.5 }}
                className="absolute inset-x-0 flex items-center justify-center z-20 pointer-events-none"
              >
                <div className="bg-white/10 backdrop-blur-md border border-white/20 px-6 py-2 rounded-full shadow-[0_0_30px_rgba(255,255,255,0.1)]">
                  <span className="text-xl font-black italic uppercase tracking-[0.3em] text-white">Stalemate</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Player Side */}
          <HandContainer 
            side="left" 
            isBattling={isBattling} 
            choice={playerChoice} 
            result={result}
            label="Ready for input" 
          />

          {/* CPU Side */}
          <HandContainer 
            side="right" 
            isBattling={isBattling} 
            choice={computerChoice} 
            result={result}
            label={isBattling ? "CPU Thinking..." : "Waiting..."} 
          />
        </div>

        {/* Footer: Controls */}
        <div className="w-full flex flex-col items-center gap-8 pb-4">
          <div className="flex gap-4 md:gap-8">
            {CHOICES.map((choice) => (
              <div key={choice} className="flex flex-col items-center gap-3">
                <button
                  disabled={isBattling}
                  onClick={() => handleChoice(choice)}
                  className={`
                    w-20 h-20 md:w-24 md:h-24 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center 
                    transition-all duration-300 group shadow-lg
                    ${isBattling ? 'opacity-50 cursor-not-allowed' : 'hover:scale-105 active:scale-95'}
                    ${choice === 'rock' ? 'hover:bg-cyan-500/20 hover:border-cyan-400' : 
                      choice === 'paper' ? 'hover:bg-fuchsia-500/20 hover:border-fuchsia-400' : 
                      'hover:bg-lime-500/20 hover:border-lime-400'}
                  `}
                >
                  <div className={`w-10 h-10 text-white/60 transition-colors duration-300
                    ${choice === 'rock' ? 'group-hover:text-cyan-400' : 
                      choice === 'paper' ? 'group-hover:text-fuchsia-400' : 
                      'group-hover:text-lime-400'}
                  `}>
                    {CHOICE_ICONS[choice]}
                  </div>
                </button>
                <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">{choice}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center gap-4">
            <div className="flex flex-wrap items-center justify-center gap-4">
              <div className="flex items-center gap-2 bg-white/5 px-3 py-1 rounded-full border border-white/10">
                <span className="text-[9px] font-mono uppercase tracking-widest text-gray-500">Tier:</span>
                {(['easy', 'medium', 'hard'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => { playSound('click', muted); setDifficulty(lvl); }}
                    className={`text-[9px] font-bold uppercase tracking-tighter transition-colors ${difficulty === lvl ? 'text-cyan-400' : 'text-white/20 hover:text-white/60'}`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 bg-white/5 px-3 py-1 rounded-full border border-white/10">
                <span className="text-[9px] font-mono uppercase tracking-widest text-gray-500">Mode:</span>
                <button
                  onClick={() => { playSound('click', muted); setScoringMode('continuous'); }}
                  className={`text-[9px] font-bold uppercase tracking-tighter transition-colors ${scoringMode === 'continuous' ? 'text-fuchsia-400' : 'text-white/20 hover:text-white/60'}`}
                >
                  Endless
                </button>
                <div className="w-px h-2 bg-white/10" />
                <button
                  onClick={() => { playSound('click', muted); setScoringMode('firstTo5'); }}
                  className={`text-[9px] font-bold uppercase tracking-tighter transition-colors ${scoringMode === 'firstTo5' ? 'text-fuchsia-400' : 'text-white/20 hover:text-white/60'}`}
                >
                  First to 5
                </button>
              </div>
            </div>
            
            <div className="flex items-center gap-2 text-[10px] text-white/20 uppercase tracking-[0.3em]">
              <div className={`w-1.5 h-1.5 rounded-full ${isBattling ? 'bg-yellow-400 animate-pulse' : 'bg-cyan-400'}`}></div>
              <span>Session ID: {difficulty.slice(0, 1).toUpperCase()}-{scoringMode === 'firstTo5' ? 'F5' : 'EN'}-{(playerHistory.length + 1).toString().padStart(2, '0')}</span>
            </div>
          </div>
        </div>

        {/* Game Over Overlay */}
        <AnimatePresence>
          {gameStatus === 'finished' && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 bg-[#050510]/90 backdrop-blur-xl flex flex-col items-center justify-center p-8 text-center"
            >
              <motion.div
                initial={{ scale: 0.8, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="max-w-md w-full space-y-8"
              >
                <div className="inline-flex p-4 rounded-full bg-white/5 border border-white/10 mb-4">
                  <Trophy className={`w-12 h-12 ${playerScore >= 5 ? 'text-yellow-400 drop-shadow-[0_0_15px_#facc15]' : 'text-gray-600'}`} />
                </div>
                
                <div className="space-y-4">
                  <h2 className="text-6xl font-black italic tracking-tighter uppercase">
                    {playerScore >= 5 ? (
                      <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-fuchsia-500 italic">Domination</span>
                    ) : (
                      <span className="text-white/40">Defeat</span>
                    )}
                  </h2>
                  <p className="text-gray-400 font-mono text-xs uppercase tracking-[0.4em]">
                    {playerScore >= 5 ? 'You have surpassed the machine.' : 'The system has optimized your tactics.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 py-8">
                  <div className="bg-white/5 p-6 rounded-3xl border border-white/10">
                    <span className="block text-[10px] uppercase tracking-widest text-white/40 mb-2">Final Score</span>
                    <span className="text-4xl font-black">{playerScore}</span>
                  </div>
                  <div className="bg-white/5 p-6 rounded-3xl border border-white/10">
                    <span className="block text-[10px] uppercase tracking-widest text-white/40 mb-2">CPU Score</span>
                    <span className="text-4xl font-black">{computerScore}</span>
                  </div>
                </div>

                <button
                  onClick={resetGame}
                  className="w-full bg-white text-black py-4 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors"
                >
                  Initialize New Session
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Side Labels */}
        <div className="hidden lg:flex absolute left-8 top-1/2 -translate-y-1/2 [writing-mode:vertical-rl] rotate-180 items-center gap-4 pointer-events-none">
          <div className="w-px h-12 bg-white/10"></div>
          <span className="text-[10px] uppercase tracking-[0.5em] text-white/20">System: Operational</span>
        </div>
        
        <div className="hidden lg:flex absolute right-8 top-1/2 -translate-y-1/2 [writing-mode:vertical-rl] items-center gap-4 pointer-events-none">
          <div className="w-px h-12 bg-white/10"></div>
          <span className="text-[10px] uppercase tracking-[0.5em] text-white/20">Difficulty: {difficulty}</span>
        </div>

        <button 
          onClick={() => setMuted(!muted)}
          className="absolute right-8 top-8 text-white/20 hover:text-white/60 transition-colors"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </main>

      {/* Confetti Effect Sim */}
      <AnimatePresence>
        {showConfetti && (
          <div className="fixed inset-0 pointer-events-none overflow-hidden z-50">
            {[...Array(60)].map((_, i) => (
              <motion.div
                key={i}
                initial={{ 
                  left: `${Math.random() * 100}%`, 
                  top: '-10%', 
                  rotate: 0,
                  scale: Math.random() * 0.5 + 0.5
                }}
                animate={{ 
                  top: '110%', 
                  rotate: 720 + Math.random() * 1000,
                  x: [0, (Math.random() - 0.5) * 200, (Math.random() - 0.5) * 400]
                }}
                transition={{ 
                  duration: 2 + Math.random() * 2, 
                  ease: [0.11, 0, 0.5, 0],
                  x: { duration: 2 + Math.random() * 2, ease: "easeInOut" }
                }}
                className={`absolute w-3 h-3 ${Math.random() > 0.5 ? 'rounded-full' : 'rounded-sm'} shadow-[0_0_10px_currentColor]`}
                style={{ 
                  backgroundColor: ['#22d3ee', '#d946ef', '#a3e635', '#facc15', '#ffffff'][i % 5] 
                }}
              />
            ))}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Sub-components ---

function ScoreCard({ label, score, active, colorClass }: { 
  label: string, score: number, active?: boolean, colorClass: string 
}) {
  return (
    <div className={`
      bg-white/5 backdrop-blur-md border rounded-2xl px-8 py-4 flex flex-col items-center min-w-[140px] transition-all duration-500
      ${active ? 'border-white/30 shadow-[0_0_30px_rgba(255,255,255,0.1)] scale-105' : 'border-white/10 shadow-[0_0_20px_rgba(0,0,0,0.5)]'}
    `}>
      <span className={`text-[10px] uppercase tracking-widest ${colorClass}`}>{label}</span>
      <span className="text-5xl font-black italic tracking-tighter tabular-nums">
        {score.toString().padStart(2, '0')}
      </span>
    </div>
  );
}

function HandContainer({ side, isBattling, choice, result, label }: { 
  side: 'left' | 'right', isBattling: boolean, choice: Choice | null, result: GameResult, label: string 
}) {
  const isLoss = (side === 'left' && result === 'lose') || (side === 'right' && result === 'win');
  const isWin = (side === 'left' && result === 'win') || (side === 'right' && result === 'lose');
  const isDraw = result === 'draw';
  
  const accentColor = side === 'left' 
    ? 'text-cyan-400 drop-shadow-[0_0_15px_rgba(34,211,238,0.5)]' 
    : 'text-fuchsia-400 drop-shadow-[0_0_15px_rgba(217,70,239,0.5)]';

  return (
    <div className="flex flex-col items-center gap-8 z-10 group">
      <div className={`
        relative w-52 h-64 md:w-64 md:h-80 rounded-[40px] bg-gradient-to-b from-white/10 to-transparent border-t border-white/20 flex items-center justify-center overflow-hidden transition-all duration-500
        ${isWin ? 'shadow-[0_0_40px_rgba(34,211,238,0.1)]' : ''}
        ${isDraw ? 'border-white/40 shadow-[0_0_20px_rgba(255,255,255,0.05)]' : ''}
      `}>
        {/* Choice glow */}
        {(isBattling || choice) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            className={`absolute inset-0 blur-3xl ${isDraw ? 'bg-white/10' : side === 'left' ? 'bg-cyan-500/20' : 'bg-fuchsia-500/20'}`} 
          />
        )}

        <motion.div
          animate={isBattling ? {
            y: [-15, 15, -15],
            rotate: side === 'left' ? [-5, 5, -5] : [5, -5, 5]
          } : isWin ? { scale: 1.1 } : isLoss ? { scale: 0.9, opacity: 0.3 } : isDraw ? { scale: [1, 1.05, 1], rotate: [0, -2, 2, 0] } : {}}
          transition={isBattling ? { repeat: Infinity, duration: 0.4 } : isDraw ? { duration: 0.4, repeat: 1 } : { duration: 0.3 }}
          className={`
            z-10 flex items-center justify-center transition-all duration-500
            ${!choice && !isBattling ? 'text-white/10' : isDraw ? 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]' : accentColor}
            ${side === 'right' ? '-scale-x-100' : ''}
          `}
        >
          <AnimatePresence mode="wait">
            {isBattling ? (
              <motion.div
                key="battling"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex gap-3"
              >
                {[0, 1, 2].map((i) => (
                  <div 
                    key={i} 
                    className="w-3 h-3 bg-white/20 rounded-full animate-pulse" 
                    style={{ animationDelay: `${i * 100}ms` }} 
                  />
                ))}
              </motion.div>
            ) : !choice ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <div className="w-16 h-16 border-2 border-dashed border-white/10 rounded-full flex items-center justify-center">
                  <Zap className="w-6 h-6 opacity-20" />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={choice}
                initial={{ scale: 0.5, opacity: 0, rotate: side === 'left' ? -45 : 45 }}
                animate={{ scale: 1, opacity: 1, rotate: 0 }}
                transition={{ type: 'spring', damping: 12 }}
                className="w-24 h-24 md:w-32 md:h-32 flex items-center justify-center"
              >
                {CHOICE_ICONS[choice]}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      <span className="text-[10px] uppercase tracking-[0.5em] text-white/40 transition-opacity duration-300">
        {choice && !isBattling ? choice : label}
      </span>
    </div>
  );
}
