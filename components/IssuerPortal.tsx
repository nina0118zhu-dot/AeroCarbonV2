

import React, { useState, useEffect } from 'react';
import { mockBackend } from '../services/mockBackend';
import { xrplApi } from '../services/xrplApi';
import { Batch, TokenState, TokenizationRequest, CarbonProject, OracleState } from '../types';
import { pdfService } from '../services/pdfService';
import { OracleExplorer } from './OracleExplorer';
import { ShieldCheck, ArrowRight, FileText, Lock, AlertCircle, Plus, UploadCloud, Database, Check, Loader2, Settings, UserCheck, AlertTriangle, Save, ClipboardCheck, Clock, Download, QrCode, BarChart3, XCircle } from 'lucide-react';

export const IssuerPortal: React.FC = () => {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [projects, setProjects] = useState<CarbonProject[]>([]);
  const [view, setView] = useState<'DASHBOARD' | 'NEW_ISSUANCE' | 'CONFIG' | 'APPROVALS'>('CONFIG');
  const [isConfigured, setIsConfigured] = useState(false);
  const [pendingRequests, setPendingRequests] = useState<TokenizationRequest[]>([]);

  // Form State
  const [formData, setFormData] = useState({
      projectName: '',
      ticker: '',
      vintage: '2024',
      totalTons: '',
      verifier: 'Verra'
  });
  const [uploadStatus, setUploadStatus] = useState<'IDLE' | 'UPLOADING' | 'DONE'>('IDLE');
  const [ipfsCid, setIpfsCid] = useState('');
  const [isIssuing, setIsIssuing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  
  // Double Issuance Prevention State
  const [uniquenessStatus, setUniquenessStatus] = useState<'unchecked' | 'checking' | 'unique' | 'duplicate'>('unchecked');

  // Success State
  const [mintedProject, setMintedProject] = useState<{project: CarbonProject, txHash: string} | null>(null);
  // Failure State (Hook Rejection)
  const [hookError, setHookError] = useState<string | null>(null);

  // Reserve Data for Dashboard
  const [oracleStats, setOracleStats] = useState<OracleState[]>([]);

  // Periodically refresh Oracle Data for the UI
  useEffect(() => {
    const fetchData = async () => {
        setBatches(mockBackend.getBatches());
        const ps = await xrplApi.getProjects();
        setProjects(ps);
        
        // Oracle Stats
        const stats: OracleState[] = [];
        const uniqueTickers = Array.from(new Set(mockBackend.getBatches().map(b => b.tokenTicker)));
        for (const t of uniqueTickers) {
            const state = await xrplApi.getOracleState(t);
            if (state) stats.push(state);
        }
        setOracleStats(stats);
    };

    if (view === 'DASHBOARD') {
        fetchData();
        const interval = setInterval(fetchData, 3000); // Polling for live updates
        return () => clearInterval(interval);
    }
  }, [view]);

  // Fetch requests when entering Approvals View
  useEffect(() => {
      if (view === 'APPROVALS') {
          loadApprovals();
      }
  }, [view]);

  const loadApprovals = async () => {
      const all = await xrplApi.getAllTokenizationRequests();
      setPendingRequests(all.filter(r => r.status === 'PENDING'));
  };

  const handleApproveRequest = async (reqId: string) => {
      setProcessingId(reqId);
      try {
          await xrplApi.approveTokenizationRequest(reqId);
          await loadApprovals(); // Refresh list
      } catch (e: any) {
          alert("Approval failed: " + e.message);
      } finally {
          setProcessingId(null);
      }
  };

  // Reset check when inputs change
  useEffect(() => {
      setUniquenessStatus('unchecked');
  }, [formData.ticker, formData.vintage]);

  const handleStateTransition = async (batchId: string, newState: TokenState) => {
    try {
        await mockBackend.updateBatchState(batchId, newState, "Manual issuer action via portal");
        setBatches(mockBackend.getBatches()); // Refresh
    } catch (e) {
        alert(e);
    }
  };

  const handleIssuerConfig = () => {
      // Simulate XRPL AccountSet transaction with SetFlag: 8 (asfRequireAuth)
      setTimeout(() => {
          setIsConfigured(true);
          setView('DASHBOARD');
      }, 1500);
  };

  const handleCheckUniqueness = async () => {
      if (!formData.ticker || !formData.vintage) return;
      setUniquenessStatus('checking');
      const isDuplicate = await mockBackend.checkDuplication(formData.ticker, formData.vintage);
      setUniquenessStatus(isDuplicate ? 'duplicate' : 'unique');
  };

  const handleDownloadExistingCert = (batch: Batch) => {
      // Find the project details for this batch
      const project = projects.find(p => p.tokenTicker === batch.tokenTicker);
      if (!project) {
          alert("Project metadata not found for this batch.");
          return;
      }
      pdfService.generateMintCertificate(
          project, 
          batch.batchId, 
          batch.txHash || 'PENDING_HASH'
      );
  };

  const getStateColor = (state: TokenState) => {
    switch(state) {
        case TokenState.DRAFT: return 'bg-gray-700 text-gray-300 border-gray-600';
        case TokenState.ISSUED: return 'bg-blue-900/50 text-blue-300 border-blue-800';
        case TokenState.AUTHORIZED: return 'bg-green-900/50 text-green-300 border-green-800';
        case TokenState.SUSPENDED: return 'bg-red-900/50 text-red-300 border-red-800';
        default: return 'bg-gray-800';
    }
  };

  // --- NEW ISSUANCE HANDLERS ---
  const handleUploadToIPFS = async () => {
      if (uniquenessStatus !== 'unique') return;
      setUploadStatus('UPLOADING');
      try {
          // Simulate IPFS upload of form data + mock PDF
          const cid = await mockBackend.uploadToIPFS({ ...formData, timestamp: Date.now() });
          setIpfsCid(cid);
          setUploadStatus('DONE');
      } catch (e) {
          alert("IPFS Upload Failed");
          setUploadStatus('IDLE');
      }
  };

  const handleSaveDraft = async () => {
      if (!ipfsCid) return;
      setIsSaving(true);
      try {
          const tonAmount = parseFloat(formData.totalTons);
          await xrplApi.saveDraftProject(
              formData.ticker, 
              tonAmount, 
              ipfsCid, 
              formData.projectName, 
              formData.vintage
          );
          setView('DASHBOARD');
          resetForm();
      } catch (e) {
          alert("Failed to save draft: " + e);
      } finally {
          setIsSaving(false);
      }
  };

  const handleIssueOnChain = async () => {
      if (!ipfsCid) return;
      setIsIssuing(true);
      setHookError(null); // Reset error
      
      try {
          const tonAmount = parseFloat(formData.totalTons);
          const result = await xrplApi.issueBatchOnChain(
              formData.ticker, 
              tonAmount, 
              ipfsCid, 
              formData.projectName, 
              formData.vintage
          );
          
          if (result.project) {
              setMintedProject({ project: result.project, txHash: result.txHash });
          } else {
             setView('DASHBOARD');
             resetForm();
          }

      } catch (e: any) {
          // Catch Hook Rejections specifically
          if (e.message.includes("HOOK_REJECTION")) {
              setHookError(e.message);
          } else {
              alert("Chain Issuance Failed: " + e.message);
          }
      } finally {
          setIsIssuing(false);
      }
  };

  const handleDownloadMintCert = () => {
      if (!mintedProject) return;
      // Generate the PDF
      pdfService.generateMintCertificate(
          mintedProject.project, 
          `${mintedProject.project.tokenTicker}-${mintedProject.project.vintage}-A`,
          mintedProject.txHash
      );
  };

  const handleFinishMinting = () => {
      setView('DASHBOARD');
      resetForm();
      setMintedProject(null);
  };

  const resetForm = () => {
      setFormData({ projectName: '', ticker: '', vintage: '2024', totalTons: '', verifier: 'Verra' });
      setUploadStatus('IDLE');
      setIpfsCid('');
      setUniquenessStatus('unchecked');
      setHookError(null);
  };

  if (mintedProject) {
      return (
          <div className="max-w-xl mx-auto animate-fade-in py-12">
               <div className="bg-xrpl-card border border-green-900 rounded-xl p-8 text-center shadow-[0_0_50px_rgba(20,83,45,0.4)]">
                    <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-6 border border-green-500/40">
                        <Check className="text-green-500 w-10 h-10" />
                    </div>
                    <h2 className="text-3xl font-bold text-white mb-2">Asset Minted Successfully</h2>
                    <p className="text-gray-400 mb-8">
                        The carbon credits <strong>{mintedProject.project.tokenTicker}</strong> have been issued on the XRP Ledger.
                    </p>

                    <div className="space-y-4 mb-8">
                        <button 
                            onClick={handleDownloadMintCert}
                            className="w-full bg-white hover:bg-gray-100 text-green-900 font-bold py-4 rounded-lg flex items-center justify-center gap-3 shadow-lg"
                        >
                            <QrCode size={20} /> Download Mint Certificate (PDF)
                        </button>
                        <p className="text-xs text-gray-500">
                            *This certificate contains the QR code required for IoT Validator scanning.
                        </p>
                    </div>

                    <button 
                        onClick={handleFinishMinting}
                        className="text-gray-400 hover:text-white text-sm"
                    >
                        Return to Dashboard
                    </button>
               </div>
          </div>
      );
  }

  // --- HOOK REJECTION UI ---
  if (hookError) {
      return (
          <div className="max-w-xl mx-auto animate-fade-in py-12">
               <div className="bg-xrpl-card border border-red-900 rounded-xl p-8 text-center shadow-[0_0_50px_rgba(220,38,38,0.2)]">
                    <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-500/40">
                        <XCircle className="text-red-500 w-10 h-10" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">Issuance Rejected by Hook</h2>
                    <p className="text-gray-400 mb-6 text-sm">
                        The <strong>Supply Assurance Hook</strong> blocked this transaction because it violates the "Proof of Reserve" constraints.
                    </p>
                    
                    <div className="bg-black/50 border border-red-900/50 p-4 rounded text-left font-mono text-xs text-red-300 mb-8 overflow-x-auto">
                        {hookError}
                    </div>

                    <button 
                        onClick={() => setHookError(null)}
                        className="bg-gray-800 hover:bg-gray-700 text-white font-bold py-3 px-8 rounded-lg"
                    >
                        Adjust Amount & Retry
                    </button>
               </div>
          </div>
      );
  }

  if (view === 'CONFIG') {
    return (
        <div className="max-w-4xl mx-auto animate-fade-in space-y-6">
            <div className="text-center mb-10">
                <h2 className="text-3xl font-bold text-white">Issuer Configuration</h2>
                <p className="text-gray-400 mt-2">Before minting Regulated Real World Assets (RWA), you must configure your XRPL account.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* KYC Card */}
                <div className="bg-xrpl-card border border-gray-800 rounded-xl p-8 flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mb-4 border border-blue-500/30">
                        <UserCheck className="text-blue-400 w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-white mb-2">1. Identity Verification</h3>
                    <div className="w-full bg-gray-900/50 rounded-lg p-4 mb-4 border border-gray-800 text-left">
                        <div className="flex justify-between text-sm mb-2">
                            <span className="text-gray-500">Legal Name</span>
                            <span className="text-white">Green Earth Foundation</span>
                        </div>
                        <div className="flex justify-between text-sm mb-2">
                            <span className="text-gray-500">Registry ID</span>
                            <span className="text-white font-mono">US-REG-998877</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-gray-500">Status</span>
                            <span className="text-green-400 font-bold flex items-center gap-1">
                                <Check size={14} /> Verified
                            </span>
                        </div>
                    </div>
                    <button disabled className="text-xs text-gray-500 uppercase font-bold tracking-wide">
                        Platform Due Diligence Passed
                    </button>
                </div>

                {/* XRPL Config Card */}
                <div className="bg-xrpl-card border border-gray-800 rounded-xl p-8 flex flex-col items-center text-center relative overflow-hidden">
                    {isConfigured && (
                        <div className="absolute inset-0 bg-green-900/90 flex items-center justify-center z-10 backdrop-blur-sm animate-fade-in">
                            <div className="text-center">
                                <Check size={48} className="text-white mx-auto mb-2" />
                                <h3 className="text-xl font-bold text-white">Configured</h3>
                                <button 
                                    onClick={() => setView('DASHBOARD')}
                                    className="mt-4 bg-white text-green-900 font-bold py-2 px-6 rounded-full hover:bg-gray-100"
                                >
                                    Go to Dashboard
                                </button>
                            </div>
                        </div>
                    )}
                    <div className="w-16 h-16 bg-xrpl-accent/10 rounded-full flex items-center justify-center mb-4 border border-xrpl-accent/30">
                        <Settings className="text-xrpl-accent w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-white mb-2">2. Ledger Configuration</h3>
                    <p className="text-sm text-gray-400 mb-6">
                        Enable <strong>Require Auth</strong> flag on-chain. This ensures no one can hold your Carbon Credits without your explicit TrustLine authorization (AML compliance).
                    </p>
                    <button 
                        onClick={handleIssuerConfig}
                        className="w-full bg-xrpl-accent hover:bg-green-400 text-black font-bold py-3 rounded-lg transition-colors"
                    >
                        {isConfigured ? 'Configuration Complete' : 'Enable "Require Auth"'}
                    </button>
                </div>
            </div>
        </div>
    );
  }

  // --- DASHBOARD VIEW ---
  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in">
        <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-4">
                <div className="bg-xrpl-accent/10 p-3 rounded-full">
                <ShieldCheck className="text-xrpl-accent w-8 h-8" />
                </div>
                <div>
                <h2 className="text-xl font-bold text-white">Issuer Governance Portal</h2>
                <p className="text-sm text-gray-400">Manage Token Lifecycle, Metadata, and Registry Sync</p>
                </div>
            </div>
            <div className="flex gap-3">
                 <button 
                    onClick={() => setView('APPROVALS')}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition-colors relative"
                >
                    <ClipboardCheck size={18} /> Approvals
                    {/* Optional Notification Dot could go here */}
                </button>
                 <button 
                    onClick={() => setView('CONFIG')}
                    className="border border-gray-700 text-gray-300 hover:text-white font-medium py-2 px-4 rounded-lg flex items-center gap-2 transition-colors"
                >
                    <Settings size={18} /> Configuration
                </button>
                <button 
                    onClick={() => setView('NEW_ISSUANCE')}
                    className="bg-white hover:bg-gray-200 text-black font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition-colors"
                >
                    <Plus size={18} /> New Issuance
                </button>
            </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT: RESERVE CONSISTENCY PANEL */}
            <div className="lg:col-span-2 bg-gray-900/50 border border-gray-800 rounded-xl p-6">
                <div className="flex items-center gap-2 mb-6">
                    <BarChart3 className="text-blue-400" />
                    <h3 className="font-bold text-white">Reserve Consistency (Oracle vs On-Chain)</h3>
                </div>
                
                <div className="space-y-6">
                    {oracleStats.length === 0 && <div className="text-gray-500 text-center">No active reserves to monitor.</div>}
                    {oracleStats.map(stat => {
                        const percentage = Math.min(100, (stat.mintedOnChain / stat.verifiedReserve) * 100);
                        const gap = stat.verifiedReserve - stat.mintedOnChain;
                        
                        return (
                            <div key={stat.ticker} className="bg-black/30 p-4 rounded-lg border border-gray-800">
                                <div className="flex justify-between items-center mb-2">
                                    <span className="font-bold text-white text-lg">{stat.ticker}</span>
                                    <span className={`text-xs font-mono px-2 py-0.5 rounded ${gap > 0 ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'}`}>
                                        Gap: {gap.toLocaleString()}t
                                    </span>
                                </div>
                                
                                {/* Progress Bar Container */}
                                <div className="relative h-6 bg-gray-800 rounded-full overflow-hidden mb-2">
                                    {/* Fill */}
                                    <div 
                                        className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-600 to-blue-400 transition-all duration-1000"
                                        style={{ width: `${percentage}%` }}
                                    ></div>
                                    {/* Marker line for reserve limit */}
                                    <div className="absolute top-0 bottom-0 right-0 w-1 bg-white opacity-50"></div>
                                </div>

                                <div className="flex justify-between text-xs text-gray-500 font-mono">
                                    <span>Minted: {stat.mintedOnChain.toLocaleString()}t</span>
                                    <span>Verified Reserve: {stat.verifiedReserve.toLocaleString()}t</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* RIGHT: ORACLE EXPLORER */}
            <div className="lg:col-span-1">
                <OracleExplorer />
            </div>
        </div>

        {/* State Machine Visualization */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {batches.map(batch => (
                <div key={batch.batchId} className="bg-xrpl-card border border-gray-800 rounded-xl p-6 relative overflow-hidden transition-all hover:border-gray-700">
                    <div className="flex justify-between items-start mb-4">
                        <div>
                            <h3 className="text-lg font-bold text-white">{batch.tokenTicker}</h3>
                            <p className="text-xs text-gray-500">{batch.batchId}</p>
                        </div>
                        <div className={`px-2 py-1 rounded text-xs border ${getStateColor(batch.state)}`}>
                            {batch.state}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="bg-black/40 rounded p-3 text-sm space-y-2">
                             <div className="flex justify-between">
                                <span className="text-gray-500">Total Tons</span>
                                <span className="text-white font-mono">{batch.totalTons.toLocaleString()}</span>
                             </div>
                             <div className="flex justify-between">
                                <span className="text-gray-500">Metadata CID</span>
                                <span className="text-xrpl-accent text-xs font-mono cursor-pointer hover:underline">{batch.metadataCid.substring(0,12)}...</span>
                             </div>
                        </div>

                        {/* Lifecycle Controls */}
                        <div className="pt-4 border-t border-gray-800 space-y-3">
                            <div>
                                <p className="text-xs text-gray-500 mb-2 uppercase font-bold">Lifecycle</p>
                                <div className="flex flex-wrap gap-2">
                                    {batch.state === TokenState.DRAFT && (
                                        <button 
                                            onClick={() => handleStateTransition(batch.batchId, TokenState.ISSUED)}
                                            className="flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white text-xs px-3 py-2 rounded w-full justify-center font-bold"
                                        >
                                            <Database size={12} /> Publish Issuance On-Chain
                                        </button>
                                    )}
                                    {batch.state === TokenState.ISSUED && (
                                        <button 
                                            onClick={() => handleStateTransition(batch.batchId, TokenState.AUTHORIZED)}
                                            className="flex items-center gap-1 bg-green-600 hover:bg-green-500 text-white text-xs px-3 py-2 rounded"
                                        >
                                            <FileText size={12} /> Sync Registry Authorization
                                        </button>
                                    )}
                                    {batch.state === TokenState.AUTHORIZED && (
                                        <button 
                                            onClick={() => handleStateTransition(batch.batchId, TokenState.SUSPENDED)}
                                            className="flex items-center gap-1 bg-red-900/50 hover:bg-red-900 text-red-300 border border-red-800 text-xs px-3 py-2 rounded"
                                        >
                                            <Lock size={12} /> Emergency Suspend
                                        </button>
                                    )}
                                    {batch.state === TokenState.SUSPENDED && (
                                        <button 
                                            onClick={() => handleStateTransition(batch.batchId, TokenState.AUTHORIZED)}
                                            className="flex items-center gap-1 bg-gray-700 hover:bg-gray-600 text-white text-xs px-3 py-2 rounded"
                                        >
                                            Re-Authorize
                                        </button>
                                    )}
                                </div>
                            </div>
                            
                            <div>
                                <p className="text-xs text-gray-500 mb-2 uppercase font-bold">Proofs</p>
                                <button 
                                    onClick={() => handleDownloadExistingCert(batch)}
                                    className="w-full bg-white hover:bg-gray-200 text-black text-xs font-bold py-2 rounded flex items-center justify-center gap-2"
                                >
                                    <QrCode size={12} /> Download Mint Cert
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    </div>
  );
};