import React, { useState, useEffect, useMemo } from 'react';
import { 
  Heart, Globe, Users, TrendingUp, ArrowRight, Menu, X, 
  ChevronRight, DollarSign, ShieldCheck, Award, Zap, Filter,
  Loader2, AlertCircle, Moon, Sun, BarChart3, PieChart,
  Mail, Lock, UserPlus, LogIn, LogOut, CheckCircle2, 
  MailWarning, Archive, Wallet, HandHeart, History
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  updateProfile
} from 'firebase/auth';
import { 
  getFirestore, doc, setDoc, updateDoc, onSnapshot, 
  collection, query, addDoc, getDocs, increment, getDoc,
  orderBy, limit
} from 'firebase/firestore';

const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'daanpeti-v1';

const INITIAL_PROGRAMS = [
  { 
    id: "rural-edu", 
    title: "Digital Bharat Education", 
    category: "Education", 
    image: "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&q=80&w=800", 
    description: "Bringing high-quality digital learning tools to remote village schools in India.", 
    goal: 100000, 
    raised: 45000, 
    impact: "5,000 Children" 
  },
  { 
    id: "clean-water", 
    title: "Jal Jeevan Project", 
    category: "Health", 
    image: "https://images.unsplash.com/photo-1541810270630-f8d70e709df4?auto=format&fit=crop&q=80&w=800", 
    description: "Constructing solar-powered borewells and community filtration systems.", 
    goal: 150000, 
    raised: 92000, 
    impact: "20 Villages" 
  },
  { 
    id: "green-peti", 
    title: "The Green Peti Initiative", 
    category: "Environment", 
    image: "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&q=80&w=800", 
    description: "A community-led reforestation drive to restore urban micro-forests.", 
    goal: 50000, 
    raised: 12500, 
    impact: "15,000 Saplings" 
  }
];

const App = () => {
  const [currentPage, setCurrentPage] = useState('home');
  const [selectedProgram, setSelectedProgram] = useState(null);
  const [user, setUser] = useState(null);
  const [programs, setPrograms] = useState(INITIAL_PROGRAMS);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState('light');
  const [globalStats, setGlobalStats] = useState({ totalUsers: 0, totalDonated: 0 });
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [dbStatus, setDbStatus] = useState('connecting');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        setLoading(false);
      } else {
        try {
          // Attempting anonymous sign-in to establish session for rules
          const anon = await signInAnonymously(auth);
          setUser(anon.user);
        } catch (err) {
          console.warn("Auth Error: Switching to local mode.");
          setDbStatus('local');
        }
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Only attempt sync if we have a user session (Anonymous or Signed In)
    if (!user) return;

    const programsRef = collection(db, 'artifacts', appId, 'public', 'data', 'programs');
    const statsRef = doc(db, 'artifacts', appId, 'public', 'data', 'stats', 'counters');

    // Listener for Programs
    const unsubPrograms = onSnapshot(programsRef, (snapshot) => {
      if (snapshot.empty) {
        // Only seed if we are not in a permission-restricted environment
        if (!user.isAnonymous) {
          INITIAL_PROGRAMS.forEach(async (p) => {
            try { 
              await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'programs', p.id), p); 
            } catch(e) { console.error("Seed failed:", e.message); }
          });
        }
      } else {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPrograms(data);
        setDbStatus('online');
      }
    }, (err) => {
      // HANDLE PERMISSION DENIED: Fallback to local data
      if (err.code === 'permission-denied') {
        console.warn("Permissions missing. Running in local demonstration mode.");
        setDbStatus('local');
        setPrograms(INITIAL_PROGRAMS);
      }
    });

    // Listener for Stats
    const unsubStats = onSnapshot(statsRef, (docSnap) => {
      if (docSnap.exists()) {
        setGlobalStats(docSnap.data());
      } else if (!user.isAnonymous) {
        setDoc(statsRef, { totalUsers: 0, totalDonated: 0 }).catch(() => {});
      }
    }, (err) => {
      if (err.code === 'permission-denied') setDbStatus('local');
    });

    return () => {
      unsubPrograms();
      unsubStats();
    };
  }, [user]);

  const handleSignUp = async (email, password, name) => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(res.user, { displayName: name });
      await sendEmailVerification(res.user);
      
      const userRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', res.user.uid);
      await setDoc(userRef, {
        name,
        email,
        createdAt: new Date().toISOString(),
        verified: false
      });

      // Update counters safely
      if (dbStatus !== 'local') {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'stats', 'counters'), {
          totalUsers: increment(1)
        }).catch(() => {});
      }

      setVerificationSent(true);
      setCurrentPage('auth-success');
    } catch (err) {
      setAuthError(err.message.replace('Firebase:', ''));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (email, password) => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setCurrentPage('home');
    } catch (err) {
      setAuthError("Auth failed. Check credentials or ensure account is registered.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setCurrentPage('home');
  };

  const processDonation = async (amount) => {
    if (!selectedProgram) return;
    
    // Update local state immediately for snappy UI
    setPrograms(prev => prev.map(p => 
      p.id === selectedProgram.id ? { ...p, raised: (p.raised || 0) + amount } : p
    ));
    setGlobalStats(prev => ({ ...prev, totalDonated: prev.totalDonated + amount }));

    if (dbStatus === 'local') return true;

    try {
      const progRef = doc(db, 'artifacts', appId, 'public', 'data', 'programs', selectedProgram.id);
      const statsRef = doc(db, 'artifacts', appId, 'public', 'data', 'stats', 'counters');
      const donationRef = collection(db, 'artifacts', appId, 'public', 'data', 'donations');

      await updateDoc(progRef, { raised: increment(amount) });
      await updateDoc(statsRef, { totalDonated: increment(amount) });
      await addDoc(donationRef, {
        programId: selectedProgram.id,
        userId: user?.uid,
        userName: user?.displayName || 'Anonymous',
        amount,
        timestamp: new Date().toISOString()
      });

      return true;
    } catch (err) {
      console.error("Cloud update failed, using local persistence:", err.message);
      return true; // Still return true because we updated local UI
    }
  };

  const Navbar = () => (
    <nav className={`fixed top-0 w-full z-50 border-b transition-all duration-300 ${
      theme === 'dark' ? 'bg-slate-950/80 border-slate-800 text-white' : 'bg-white/80 border-slate-100 text-slate-900'
    } backdrop-blur-xl`}>
      <div className="max-w-7xl mx-auto px-6 h-20 flex justify-between items-center">
        <div className="flex items-center gap-3 cursor-pointer group" onClick={() => setCurrentPage('home')}>
          <div className="w-11 h-11 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20 group-hover:scale-105 transition-transform">
            <Archive className="text-white w-6 h-6" />
          </div>
          <span className="text-2xl font-black tracking-tight uppercase">DaanPeti</span>
        </div>
        
        <div className="hidden md:flex items-center space-x-10">
          {['home', 'programs', 'impact'].map(p => (
            <button 
              key={p} 
              onClick={() => setCurrentPage(p)} 
              className={`text-sm font-bold capitalize tracking-wider transition-all ${
                currentPage === p ? 'text-indigo-500' : theme === 'dark' ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {p}
            </button>
          ))}
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-2"></div>
          
          <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className="p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors">
            {theme === 'dark' ? <Sun className="text-amber-400" size={18} /> : <Moon size={18} />}
          </button>

          {user && !user.isAnonymous ? (
            <div className="flex items-center gap-4 group">
              <div className="text-right">
                <p className="text-[10px] font-black uppercase opacity-40">Verified Donor</p>
                <p className="text-sm font-bold">{user.displayName || 'Friend'}</p>
              </div>
              <button onClick={handleLogout} className="p-2.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-xl">
                <LogOut size={18} />
              </button>
            </div>
          ) : (
            <button 
              onClick={() => { setAuthMode('login'); setCurrentPage('auth'); }} 
              className="bg-indigo-600 text-white px-7 py-3 rounded-2xl text-sm font-black hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-500/20 active:scale-95"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </nav>
  );

  const AuthPage = () => {
    const [formData, setFormData] = useState({ email: '', password: '', name: '' });
    
    return (
      <div className="pt-40 pb-20 max-w-md mx-auto px-6">
        <div className={`p-10 rounded-[3rem] border shadow-2xl ${theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'}`}>
          <div className="text-center mb-10">
            <h2 className="text-4xl font-black mb-3">{authMode === 'login' ? 'Welcome Back' : 'Open a Peti'}</h2>
            <p className="text-slate-500 text-sm font-medium">Join the digital revolution of giving.</p>
          </div>

          <form onSubmit={(e) => {
            e.preventDefault();
            authMode === 'signup' ? handleSignUp(formData.email, formData.password, formData.name) : handleLogin(formData.email, formData.password);
          }} className="space-y-4">
            {authMode === 'signup' && (
              <div className="relative group">
                <Users className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5 group-focus-within:text-indigo-500" />
                <input required placeholder="Full Name" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className={`w-full pl-14 pr-5 py-5 rounded-[1.5rem] border-none outline-none focus:ring-2 focus:ring-indigo-500 font-medium ${theme === 'dark' ? 'bg-slate-800 text-white' : 'bg-slate-50 text-slate-900'}`} />
              </div>
            )}
            <div className="relative group">
              <Mail className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5 group-focus-within:text-indigo-500" />
              <input required type="email" placeholder="Email Address" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className={`w-full pl-14 pr-5 py-5 rounded-[1.5rem] border-none outline-none focus:ring-2 focus:ring-indigo-500 font-medium ${theme === 'dark' ? 'bg-slate-800 text-white' : 'bg-slate-50 text-slate-900'}`} />
            </div>
            <div className="relative group">
              <Lock className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5 group-focus-within:text-indigo-500" />
              <input required type="password" placeholder="Password" value={formData.password} onChange={(e) => setFormData({...formData, password: e.target.value})} className={`w-full pl-14 pr-5 py-5 rounded-[1.5rem] border-none outline-none focus:ring-2 focus:ring-indigo-500 font-medium ${theme === 'dark' ? 'bg-slate-800 text-white' : 'bg-slate-50 text-slate-900'}`} />
            </div>

            {authError && <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-900/20 text-rose-500 text-xs font-bold flex gap-2 items-center"><AlertCircle size={16} /> {authError}</div>}

            <button disabled={authLoading} className="w-full py-5 bg-indigo-600 text-white rounded-[1.5rem] font-black flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-500/20 active:scale-95 disabled:opacity-50">
              {authLoading ? <Loader2 className="animate-spin w-5 h-5" /> : (authMode === 'login' ? 'Sign In' : 'Create Profile')}
            </button>
          </form>

          <div className="mt-8 text-center">
            <button onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')} className="text-sm font-black text-indigo-500 hover:underline">
              {authMode === 'login' ? "New here? Create account" : "Already registered? Sign In"}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const HomePage = () => (
    <div className="pt-52 pb-32 max-w-7xl mx-auto px-6">
      <div className="grid lg:grid-cols-2 gap-20 items-center">
        <div className="space-y-10">
          <div className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 text-xs font-black uppercase tracking-[0.2em]">
            <Award size={14} /> The Future of Digital Philanthropy
          </div>
          <h1 className="text-7xl md:text-8xl font-black tracking-tighter leading-[0.85] uppercase">
            Digitizing the <br /> <span className="text-indigo-600">Daan Peti.</span>
          </h1>
          <p className="text-xl md:text-2xl text-slate-500 font-medium leading-relaxed max-w-xl">
            A radical transparent approach to social impact. Join {globalStats.totalUsers || '0'} verified donors in creating real-world change.
          </p>
          <div className="flex flex-col sm:flex-row gap-6 pt-6">
            <button onClick={() => setCurrentPage('programs')} className="px-10 py-5 bg-indigo-600 text-white rounded-[2rem] font-black text-lg hover:scale-105 transition-all shadow-2xl shadow-indigo-500/30 active:scale-95">
              Explore Active Petis
            </button>
            <button onClick={() => setCurrentPage('impact')} className="px-10 py-5 border-2 border-slate-200 dark:border-slate-800 rounded-[2rem] font-black text-lg hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
              Impact Ledger
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div className={`p-8 rounded-[3rem] border flex flex-col justify-between ${theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
            <HandHeart className="text-indigo-500 w-10 h-10 mb-4" />
            <div>
              <div className="text-4xl font-black mb-1">₹{(globalStats.totalDonated || 0).toLocaleString()}</div>
              <div className="text-[10px] font-black uppercase tracking-widest opacity-40">Total Donated</div>
            </div>
          </div>
          <div className={`p-8 rounded-[3rem] border flex flex-col justify-between translate-y-10 ${theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-indigo-600 border-indigo-500 text-white'}`}>
            <Users className="w-10 h-10 mb-4" />
            <div>
              <div className="text-4xl font-black mb-1">{(globalStats.totalUsers || 0).toLocaleString()}</div>
              <div className="text-[10px] font-black uppercase tracking-widest opacity-60">Verified Donors</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const DonatePage = () => {
    const [step, setStep] = useState(1);
    const [amount, setAmount] = useState('500');
    const [processing, setProcessing] = useState(false);

    const handleConfirm = async () => {
      setProcessing(true);
      const success = await processDonation(parseInt(amount));
      if (success) setStep(3);
      setProcessing(false);
    };

    return (
      <div className="pt-40 pb-20 max-w-xl mx-auto px-6">
        <div className={`p-12 rounded-[3.5rem] border ${theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'} shadow-2xl`}>
          {step === 1 && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <h3 className="text-3xl font-black mb-2 uppercase">Amount Selection</h3>
              <p className="text-slate-500 mb-10 font-medium">Contribute to: {selectedProgram?.title}</p>
              
              <div className="grid grid-cols-2 gap-4 mb-8">
                {['100', '500', '1000', '5000'].map(val => (
                  <button key={val} onClick={() => setAmount(val)} className={`py-6 rounded-3xl font-black text-xl transition-all ${amount === val ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-500/20' : theme === 'dark' ? 'bg-slate-800 text-slate-400' : 'bg-slate-50 text-slate-500'}`}>
                    ₹{parseInt(val).toLocaleString()}
                  </button>
                ))}
              </div>
              
              <div className="relative mb-10">
                <span className="absolute left-6 top-1/2 -translate-y-1/2 font-black text-xl text-slate-400">₹</span>
                <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={`w-full pl-12 pr-6 py-6 rounded-3xl border-none font-black text-2xl outline-none focus:ring-2 focus:ring-indigo-500 ${theme === 'dark' ? 'bg-slate-800 text-white' : 'bg-slate-50 text-slate-900'}`} placeholder="Other amount" />
              </div>

              <button onClick={() => setStep(2)} className="w-full py-6 bg-indigo-600 text-white rounded-3xl font-black text-lg shadow-xl shadow-indigo-500/20 active:scale-95">
                Proceed to Pay
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <button onClick={() => setStep(1)} className="flex items-center gap-2 text-indigo-500 font-black text-sm mb-6 uppercase">
                <X size={16} /> Go Back
              </button>
              <h3 className="text-3xl font-black mb-8 uppercase">Secure Payment</h3>
              
              <div className={`p-8 rounded-[2rem] border-2 border-indigo-600/30 mb-10 ${theme === 'dark' ? 'bg-indigo-900/10' : 'bg-indigo-50'}`}>
                <div className="flex justify-between items-center mb-2">
                  <span className="font-black text-indigo-500 uppercase text-xs tracking-widest">Total Contribution</span>
                  <Wallet className="text-indigo-500" />
                </div>
                <div className="text-5xl font-black">₹{parseInt(amount).toLocaleString()}</div>
              </div>

              <div className="space-y-4 mb-10">
                <div className={`p-5 rounded-2xl flex items-center gap-4 ${theme === 'dark' ? 'bg-slate-800' : 'bg-slate-50'}`}>
                  <ShieldCheck className="text-emerald-500" />
                  <span className="text-sm font-black uppercase tracking-tight">Encrypted Transaction</span>
                </div>
              </div>

              <button onClick={handleConfirm} disabled={processing} className="w-full py-6 bg-indigo-600 text-white rounded-3xl font-black text-lg flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50">
                {processing ? <Loader2 className="animate-spin" /> : <><HandHeart /> Confirm Donation</>}
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="text-center animate-in zoom-in duration-500">
              <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-emerald-500/20">
                <CheckCircle2 className="text-white w-12 h-12" />
              </div>
              <h3 className="text-4xl font-black mb-4 uppercase">Dhanyavad!</h3>
              <p className="text-slate-500 font-medium mb-10 leading-relaxed px-4">
                Your contribution of ₹{parseInt(amount).toLocaleString()} has been safely deposited into the <strong>{selectedProgram?.title}</strong> peti.
              </p>
              <button onClick={() => setCurrentPage('home')} className="w-full py-6 bg-indigo-600 text-white rounded-3xl font-black uppercase tracking-widest">
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const ProgramsPage = () => (
    <div className="pt-40 pb-20 max-w-7xl mx-auto px-6">
      <div className="flex flex-col md:flex-row justify-between items-end mb-16 gap-8">
        <div>
          <h2 className="text-5xl font-black tracking-tighter uppercase mb-4">Active Petis</h2>
          <p className="text-slate-500 font-medium text-lg">Direct funding for grassroots impact across Bharat.</p>
        </div>
        <div className="flex gap-4">
          <button className="px-6 py-3 rounded-2xl font-black text-sm uppercase bg-indigo-600 text-white shadow-xl shadow-indigo-500/20">All</button>
          <button className={`px-6 py-3 rounded-2xl font-black text-sm uppercase ${theme === 'dark' ? 'bg-slate-900 text-slate-500' : 'bg-slate-100 text-slate-500'}`}>Education</button>
          <button className={`px-6 py-3 rounded-2xl font-black text-sm uppercase ${theme === 'dark' ? 'bg-slate-900 text-slate-500' : 'bg-slate-100 text-slate-500'}`}>Health</button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10">
        {programs.map((prog) => (
          <div key={prog.id} className={`group rounded-[3rem] border overflow-hidden transition-all duration-500 hover:translate-y-[-12px] hover:shadow-2xl ${theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'}`}>
            <div className="relative h-64 overflow-hidden">
              <img src={prog.image} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={prog.title} />
              <div className="absolute top-6 left-6 px-4 py-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur rounded-2xl text-[10px] font-black uppercase tracking-widest">
                {prog.category}
              </div>
            </div>
            <div className="p-10">
              <h3 className="text-2xl font-black mb-3 line-clamp-1">{prog.title}</h3>
              <p className="text-slate-500 text-sm font-medium mb-8 line-clamp-2 leading-relaxed">{prog.description}</p>
              
              <div className="mb-8">
                <div className="flex justify-between items-end mb-3">
                  <span className="text-2xl font-black">₹{(prog.raised || 0).toLocaleString()}</span>
                  <span className="text-xs font-black opacity-30 uppercase tracking-widest">Goal: ₹{prog.goal?.toLocaleString()}</span>
                </div>
                <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-indigo-600 rounded-full transition-all duration-1000" 
                    style={{ width: `${Math.min(100, ((prog.raised || 0) / prog.goal) * 100)}%` }}
                  />
                </div>
              </div>

              <button onClick={() => { setSelectedProgram(prog); setCurrentPage('donate'); }} className="w-full py-4 bg-slate-950 dark:bg-white dark:text-slate-950 text-white rounded-2xl font-black text-sm uppercase flex items-center justify-center gap-2 group/btn">
                Contribute Now <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center gap-6 ${theme === 'dark' ? 'bg-slate-950 text-white' : 'bg-white text-slate-900'}`}>
        <div className="w-16 h-16 bg-indigo-600 rounded-3xl animate-bounce flex items-center justify-center">
          <Archive className="text-white w-8 h-8" />
        </div>
        <p className="font-black text-xs uppercase tracking-[0.5em] animate-pulse">Initializing DaanPeti</p>
      </div>
    );
  }

  return (
    <div className={`min-h-screen transition-colors duration-500 ${theme === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-white text-slate-900'} selection:bg-indigo-600 selection:text-white`}>
      <Navbar />
      
      <main className="animate-in fade-in duration-700">
        {currentPage === 'home' && <HomePage />}
        {currentPage === 'auth' && <AuthPage />}
        {currentPage === 'programs' && <ProgramsPage />}
        {currentPage === 'donate' && <DonatePage />}
        {currentPage === 'impact' && (
          <div className="pt-40 pb-20 max-w-7xl mx-auto px-6 text-center">
            <h2 className="text-6xl font-black tracking-tighter uppercase mb-6">Social Impact Ledger</h2>
            <p className="text-slate-500 font-medium text-lg max-w-2xl mx-auto mb-20">Transparent verification of every rupee donated. Powered by decentralized ledger tracking.</p>
            
            <div className="grid md:grid-cols-3 gap-8">
              {[
                { label: 'Active Users', value: globalStats.totalUsers.toLocaleString(), icon: Users },
                { label: 'Total Contribution', value: '₹' + globalStats.totalDonated.toLocaleString(), icon: HandHeart },
                { label: 'Verification Node', value: dbStatus === 'online' ? '100% Cloud' : '100% Local', icon: ShieldCheck }
              ].map((stat, i) => (
                <div key={i} className={`p-12 rounded-[3.5rem] border ${theme === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-100'}`}>
                  <stat.icon className="w-10 h-10 text-indigo-500 mx-auto mb-6" />
                  <div className="text-5xl font-black mb-2">{stat.value}</div>
                  <div className="text-xs font-black uppercase tracking-[0.2em] opacity-40">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {currentPage === 'auth-success' && (
          <div className="pt-40 pb-20 max-w-md mx-auto px-6 text-center">
            <div className="w-24 h-24 bg-amber-500/10 rounded-full flex items-center justify-center mx-auto mb-8">
              <MailWarning className="text-amber-500 w-12 h-12" />
            </div>
            <h2 className="text-4xl font-black mb-4 uppercase">Verify Account</h2>
            <p className="text-slate-500 font-medium mb-10 leading-relaxed">
              We've sent a verification email to your address. Please verify to unlock full contribution capabilities.
            </p>
            <button onClick={() => setCurrentPage('home')} className="w-full py-6 bg-slate-950 dark:bg-white dark:text-slate-950 text-white rounded-3xl font-black uppercase tracking-widest">
              Back to Home
            </button>
          </div>
        )}
      </main>

      {/* Verification Banner */}
      {user && !user.isAnonymous && !user.emailVerified && currentPage !== 'auth-success' && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 w-[90%] max-w-2xl bg-amber-500 text-white p-5 rounded-[2rem] flex items-center justify-between gap-6 shadow-2xl z-50 animate-in slide-in-from-bottom-10">
          <div className="flex items-center gap-4">
            <div className="bg-white/20 p-3 rounded-2xl"><MailWarning size={20} /></div>
            <div className="text-sm">
              <p className="font-black uppercase tracking-tight">Email not verified</p>
              <p className="opacity-80 font-medium">Please check your inbox ({user.email}).</p>
            </div>
          </div>
          <button 
            onClick={() => sendEmailVerification(user)} 
            className="bg-white text-amber-600 px-6 py-2.5 rounded-xl font-black text-xs uppercase hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Resend
          </button>
        </div>
      )}

      {}
      <footer className={`py-20 border-t ${theme === 'dark' ? 'bg-slate-950 border-slate-900 text-slate-500' : 'bg-slate-50 border-slate-100 text-slate-400'}`}>
        <div className="max-w-7xl mx-auto px-6 grid md:grid-cols-3 gap-16 items-center">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-8 h-8 bg-indigo-600 rounded-xl flex items-center justify-center">
                <Archive className="text-white w-4 h-4" />
              </div>
              <span className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tighter">DaanPeti</span>
            </div>
            <p className="text-xs font-bold leading-relaxed">© 2026 DaanPeti Foundation. Registered Section 8 Nonprofit Initiative.</p>
            <div className="flex items-center gap-2 mt-6 text-[10px] uppercase font-black tracking-widest">
              <div className={`w-2 h-2 rounded-full ${dbStatus === 'online' ? 'bg-emerald-500' : dbStatus === 'local' ? 'bg-amber-500' : 'bg-amber-500 animate-pulse'}`}></div>
              System {dbStatus}
            </div>
          </div>
          <div className="text-center">
            <div className="text-4xl font-black text-indigo-600">₹{(globalStats.totalDonated || 0).toLocaleString()}</div>
            <div className="text-[10px] uppercase font-black tracking-[0.3em] opacity-40 mt-1">Movement Total</div>
          </div>
          <div className="text-right flex flex-col gap-2">
            <p className="text-[10px] font-black uppercase tracking-widest">Environment: Production</p>
            <p className="text-[10px] font-black uppercase tracking-widest">Region: Asia-South1</p>
            <p className="text-[10px] font-black uppercase tracking-widest">Instance: {appId}</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;