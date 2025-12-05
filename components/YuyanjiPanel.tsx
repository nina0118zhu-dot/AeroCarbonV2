import React, { useState, useEffect, useRef } from 'react';
import { runYuyanjiAudit, analyzeProject } from '../services/geminiService';
import { YuyanjiAuditResult, ChatMessage } from '../types';
import { Bot, Send, Loader2, ShieldCheck, AlertTriangle, CheckCircle, BrainCircuit } from 'lucide-react';

interface YuyanjiPanelProps {
  activeContext: any; // Can be a Project, a Wallet, or general context
}

export const YuyanjiPanel: React.FC<YuyanjiPanelProps> = ({ activeContext }) => {
  const [mode, setMode] = useState<'CHAT' | 'AUDIT'>('CHAT');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<YuyanjiAuditResult | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Initial Welcome
  useEffect(() => {
    setMessages([{
        role: 'model',
        text: "Hello, I am **Yuyanji (语言机)**, your AI Compliance Auditor. \n\nI can analyze reserve proofs, explain Hook logic, and audit carbon assets in real-time. Ask me anything or switch to the **Audit Tab** for a deep scan.",
        timestamp: new Date()
    }]);
  }, []);

  // Auto-Trigger Audit if context changes to a specific asset in Issuer Portal
  useEffect(() => {
      if (activeContext && activeContext.type === 'ASSET_VIEW' && activeContext.ticker) {
          handleRunAudit(activeContext);
      }
  }, [activeContext]);

  const handleRunAudit = async (context: any) => {
      setMode('AUDIT');
      setIsAuditing(true);
      const result = await runYuyanjiAudit(context);
      setAuditResult(result);
      setIsAuditing(false);
  };

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMsg: ChatMessage = { role: 'user', text: input, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const contextStr = activeContext ? JSON.stringify(activeContext) : "General XRPL Context";
    const responseText = await analyzeProject(contextStr, input);

    const botMsg: ChatMessage = { role: 'model', text: responseText, timestamp: new Date() };
    setMessages(prev => [...prev, botMsg]);
    setIsLoading(false);
  };

  return (
    <div className="flex flex-col h-full bg-[#111316] border-l border-gray-800 w-80 fixed right-0 top-16 bottom-0 z-20 shadow-2xl">
      
      {/* Header */}
      <div className="p-4 border-b border-gray-800 bg-gray-900/80 backdrop-blur flex items-center gap-3">
        <div className="relative">
            <div className="w-8 h-8 bg-blue-600/20 rounded-lg flex items-center justify-center border border-blue-500/30">
                <BrainCircuit className="text-blue-400 w-5 h-5" />
            </div>
            <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-[#111316]"></div>
        </div>
        <div>
          <h3 className="text-sm font-bold text-white">Yuyanji Auditor</h3>
          <p className="text-[10px] text-gray-400 uppercase tracking-wider">AI Compliance Engine</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-800">
          <button 
            onClick={() => setMode('CHAT')}
            className={`flex-1 py-3 text-xs font-bold transition-colors ${mode === 'CHAT' ? 'text-blue-400 border-b-2 border-blue-400 bg-blue-900/10' : 'text-gray-500 hover:text-white'}`}
          >
            Assistant Chat
          </button>
          <button 
            onClick={() => setMode('AUDIT')}
            className={`flex-1 py-3 text-xs font-bold transition-colors ${mode === 'AUDIT' ? 'text-blue-400 border-b-2 border-blue-400 bg-blue-900/10' : 'text-gray-500 hover:text-white'}`}
          >
            Live Audit
          </button>
      </div>

      {/* BODY: CHAT MODE */}
      {mode === 'CHAT' && (
        <>
            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                {messages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[90%] rounded-lg p-3 text-sm leading-relaxed ${
                    msg.role === 'user' 
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20' 
                        : 'bg-gray-800 text-gray-200 border border-gray-700'
                    }`}>
                    <div dangerouslySetInnerHTML={{ __html: msg.text.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') }} />
                    </div>
                </div>
                ))}
                {isLoading && (
                <div className="flex justify-start">
                    <div className="bg-gray-800 rounded-lg p-3">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                    </div>
                </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <div className="p-4 border-t border-gray-800 bg-gray-900/50">
                <div className="flex gap-2">
                <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                    placeholder="Ask about compliance..."
                    className="flex-1 bg-black border border-gray-700 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors placeholder:text-gray-600"
                />
                <button 
                    onClick={handleSend}
                    disabled={isLoading}
                    className="bg-blue-600 text-white p-2 rounded-md hover:bg-blue-500 transition-colors disabled:opacity-50"
                >
                    <Send className="w-4 h-4" />
                </button>
                </div>
            </div>
        </>
      )}

      {/* BODY: AUDIT MODE */}
      {mode === 'AUDIT' && (
          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
              {!activeContext ? (
                  <div className="flex flex-col items-center justify-center h-64 text-center opacity-50">
                      <ShieldCheck size={48} className="mb-4 text-gray-600" />
                      <p className="text-sm text-gray-400">Select an asset or project in the main view to run a targeted audit.</p>
                  </div>
              ) : isAuditing ? (
                  <div className="flex flex-col items-center justify-center h-64 text-center">
                       <Loader2 size={32} className="mb-4 text-blue-400 animate-spin" />
                       <h4 className="text-white font-bold">Yuyanji is analyzing...</h4>
                       <p className="text-xs text-gray-400 mt-2">Checking Oracle Consistency</p>
                       <p className="text-xs text-gray-400">Verifying Hook Constraints</p>
                       <p className="text-xs text-gray-400">Scanning Proof Logs</p>
                  </div>
              ) : auditResult ? (
                  <div className="space-y-6 animate-fade-in">
                      {/* Risk Score Card */}
                      <div className={`p-4 rounded-xl border ${
                          auditResult.riskScore > 50 ? 'bg-red-900/20 border-red-800' : 
                          auditResult.riskScore > 10 ? 'bg-yellow-900/20 border-yellow-800' :
                          'bg-green-900/20 border-green-800'
                      }`}>
                          <div className="flex justify-between items-center mb-2">
                              <h4 className="text-sm font-bold text-gray-300">Risk Score</h4>
                              <span className={`text-xl font-bold ${
                                   auditResult.riskScore > 50 ? 'text-red-400' : 
                                   auditResult.riskScore > 10 ? 'text-yellow-400' :
                                   'text-green-400'
                              }`}>{auditResult.riskScore}/100</span>
                          </div>
                          <div className="w-full bg-black/50 h-2 rounded-full overflow-hidden">
                              <div 
                                className={`h-full ${
                                    auditResult.riskScore > 50 ? 'bg-red-500' : 
                                    auditResult.riskScore > 10 ? 'bg-yellow-500' :
                                    'bg-green-500'
                                }`} 
                                style={{ width: `${auditResult.riskScore}%`}}
                              ></div>
                          </div>
                      </div>

                      {/* Summary */}
                      <div className="text-sm text-gray-300 leading-relaxed bg-gray-800/30 p-3 rounded border border-gray-700">
                          {auditResult.summary}
                      </div>

                      {/* Hook Analysis */}
                      <div>
                          <h4 className="text-xs text-gray-500 font-bold uppercase mb-2 flex items-center gap-1">
                              <BrainCircuit size={12} /> Hook Analysis
                          </h4>
                          <div className="text-xs text-blue-300 font-mono bg-blue-900/10 p-2 rounded border border-blue-900/30">
                              {auditResult.hookAnalysis}
                          </div>
                      </div>

                      {/* Issues & Recs */}
                      {auditResult.issues.length > 0 && (
                          <div>
                            <h4 className="text-xs text-gray-500 font-bold uppercase mb-2 flex items-center gap-1">
                                <AlertTriangle size={12} /> Detected Issues
                            </h4>
                            <ul className="list-disc list-inside text-xs text-red-300 space-y-1">
                                {auditResult.issues.map((issue, i) => <li key={i}>{issue}</li>)}
                            </ul>
                          </div>
                      )}

                       {auditResult.recommendations.length > 0 && (
                          <div>
                            <h4 className="text-xs text-gray-500 font-bold uppercase mb-2 flex items-center gap-1">
                                <CheckCircle size={12} /> Governance Actions
                            </h4>
                            <ul className="list-disc list-inside text-xs text-green-300 space-y-1">
                                {auditResult.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
                            </ul>
                          </div>
                      )}

                      <button 
                        onClick={() => handleRunAudit(activeContext)}
                        className="w-full py-2 bg-gray-800 hover:bg-gray-700 rounded text-xs text-gray-300 transition-colors"
                      >
                          Re-Run Audit
                      </button>
                  </div>
              ) : null}
          </div>
      )}
    </div>
  );
};