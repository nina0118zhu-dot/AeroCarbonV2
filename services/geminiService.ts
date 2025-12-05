import { GoogleGenAI } from "@google/genai";
import { YuyanjiAuditResult } from "../types";

// Initialize Gemini
// NOTE: In a real production app, ensure API_KEY is set in environment variables
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

// --- AI AUDITOR ---

export const runYuyanjiAudit = async (
  contextData: any
): Promise<YuyanjiAuditResult> => {
  try {
    const model = 'gemini-2.5-flash';
    
    const systemInstruction = `You are the Intelligent Compliance Auditor for the AeroCarbon Platform.
    
    Your goal is to analyze the provided Carbon Asset Data (Oracle Reserves vs On-Chain Minting) and generate a structured audit report.
    
    Rules:
    1. Calculate the Gap = VerifiedReserve - MintedOnChain.
    2. If Gap < 0, Risk Score is 100 (Critical Over-issuance).
    3. If Gap is small (< 10% of Reserve), Risk Score is Medium (Near Capacity).
    4. If Gap is healthy, Risk Score is Low.
    5. Analyze the "Hook Constraints" - explain if the hook will blocking minting.
    
    Input JSON:
    ${JSON.stringify(contextData)}
    
    Output JSON Schema:
    {
      "summary": "Short paragraph summarizing the asset status.",
      "riskScore": number (0-100),
      "complianceHealth": "GREEN" | "YELLOW" | "RED",
      "issues": ["List of potential risks..."],
      "recommendations": ["Governance actions to take..."],
      "hookAnalysis": "Explanation of what the XRPL Hook will do."
    }
    
    Return ONLY valid JSON.`;

    const response = await ai.models.generateContent({
      model: model,
      contents: "Perform Audit",
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        temperature: 0.2,
      }
    });

    const text = response.text || "{}";
    return JSON.parse(text) as YuyanjiAuditResult;

  } catch (error) {
    console.error("Audit Error:", error);
    // Fallback Mock
    return {
        summary: "AI Audit Service temporarily unavailable. Using fallback logic.",
        riskScore: 0,
        complianceHealth: 'GREEN',
        issues: [],
        recommendations: ["Check manual logs"],
        hookAnalysis: "Service offline"
    };
  }
};

export const analyzeProject = async (
  projectContext: string,
  userQuery: string
): Promise<string> => {
  try {
    const model = 'gemini-2.5-flash';
    
    const systemInstruction = `You are the AeroCarbon AI, an expert Carbon Credit Auditor and XRPL Blockchain Analyst. 
    You are assisting a user on the "AeroCarbon" platform.
    
    Your role is to:
    1. Analyze carbon project metadata for "Greenwashing" risks.
    2. Explain XRPL technical concepts (Trustlines, Tokenization, Hooks, Oracle) simply.
    3. Verify if a project meets standards like Verra or Gold Standard based on the provided context.
    
    Context about the specific project being viewed:
    ${projectContext}
    
    Keep responses concise, professional, and data-driven. Use Markdown for formatting.`;

    const response = await ai.models.generateContent({
      model: model,
      contents: userQuery,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.3, // Low temperature for factual/analytical responses
      }
    });

    return response.text || "I could not generate an analysis at this time.";

  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Audit Assistant Error: Unable to connect to the AI verification node. Please check your API key.";
  }
};

export const auditScanResult = async (scanData: any): Promise<string> => {
  try {
    const model = 'gemini-2.5-flash';
    const systemInstruction = `You are an IoT Verification Node for the AeroCarbon Blockchain.
    Input: JSON data scanned from a physical QR code on a Carbon Credit Certificate.
    Task: Verify the logical consistency of the data and provide a "Compliance Status" summary.
    
    Rules:
    - If status is 'ISSUED', confirm the asset is active.
    - If status is 'RETIRED', confirm it is burned and cannot be traded.
    - Check if the vintage looks reasonable (e.g. not in the future).
    - Provide a "Risk Score" (Low/Medium/High).
    
    Output Format: Short paragraph, bold key findings.`;

    const response = await ai.models.generateContent({
      model: model,
      contents: `Scan Data: ${JSON.stringify(scanData)}`,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.2,
      }
    });

    return response.text || "AI Verification failed.";
  } catch (error) {
    return "AI Node Offline: Could not perform deep audit.";
  }
};