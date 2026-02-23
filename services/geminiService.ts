import { GoogleGenAI, Type, HarmCategory, HarmBlockThreshold } from "@google/genai";

// Inicialização segura do cliente Gemini
// A chave é injetada pelo Vite via process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export interface AiTipResponse {
  text: string;
  sources?: { uri: string; title: string }[];
}

const FALLBACK_QUOTES = [
  "O único treino ruim é aquele que não aconteceu.",
  "Disciplina é fazer o que precisa ser feito, mesmo sem vontade.",
  "Se fosse fácil, todo mundo faria.",
  "Seu corpo aguenta quase qualquer coisa. É sua mente que você precisa convencer.",
  "Progresso é progresso, não importa a velocidade.",
  "A dor de hoje é a força de amanhã.",
  "Não pare quando estiver cansado, pare quando tiver terminado.",
  "Foco no processo, não apenas no resultado."
];

export const getMotivationalQuote = async (): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: 'Give me a short, intense motivational quote for gym/workout. Max 15 words. Just the quote.',
    });
    return response.text?.replace(/"/g, '') || FALLBACK_QUOTES[0];
  } catch (error: any) {
    return FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)];
  }
};

export const getExerciseTip = async (exerciseName: string): Promise<AiTipResponse> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Give me a quick, professional form tip for the exercise "${exerciseName}" to avoid injury or improve activation. Max 30 words.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || "Mantenha a postura correta e controle o movimento.";
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    const sources = chunks
      ?.map((chunk: any) => chunk.web ? { uri: chunk.web.uri, title: chunk.web.title } : null)
      .filter((s: any) => s !== null) as { uri: string; title: string }[] | undefined;

    return { text, sources };
  } catch (error: any) {
    return { text: "Concentre-se na conexão mente-músculo e respire corretamente." };
  }
};

export const scanWorkoutFromImage = async (base64Image: string): Promise<any> => {
  try {
    // Detect mime type or default to jpeg
    const mimeMatch = base64Image.match(/^data:(.*);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const cleanBase64 = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
    
    // Using gemini-3-flash-preview which is superior for vision tasks
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: cleanBase64
            }
          },
          {
            text: `You are an expert fitness coach and data analyst specialized in parsing workout routines from images. Analyze this image (whiteboard, paper, screenshot, or app interface) and extract the workout plan into a strictly valid JSON object.

            **CRITICAL INSTRUCTIONS:**
            1. **OCR Correction:** Correct common OCR errors (e.g., "1eg press" -> "Leg Press", "Lat pu11down" -> "Lat Pulldown", "3x1O" -> "3x10").
            2. **Infer Missing Data:** 
               - If 'sets' are missing but 'reps' are present, infer 3 sets.
               - If 'reps' are missing, infer a standard range (e.g., 10-12) based on the exercise type (Hypertrophy vs Strength).
               - If an exercise name is ambiguous, use the most likely standard gym exercise.
            3. **Language:** Translate exercise names to Portuguese (PT-BR) if they are in English. Keep universal names (e.g., "Burpee", "Squat" -> "Agachamento") if common in Brazil.
            4. **Structure:** Group exercises under a meaningful 'workoutName' (e.g., "Treino de Pernas", "Full Body"). If the image contains multiple workouts (e.g., "Treino A" and "Treino B"), **only extract the first one or the most prominent one**.
            5. **Ignore Noise:** Ignore dates, motivational quotes, or irrelevant headers/footers.

            **Output JSON Structure:**
            {
              "workoutName": "String (e.g., 'Treino de Peito')",
              "exercises": [
                {
                  "name": "String (Corrected and Translated Name)",
                  "setsCount": Number (Integer, default 3 if missing),
                  "repsSuggested": Number (Integer, use the higher end if a range is given, e.g., 10-12 -> 12. Default 12 if missing)
                }
              ]
            }

            **IMPORTANT:** Return ONLY the raw JSON string. Do not use Markdown code blocks (\`\`\`json). Do not add any explanation text.`
          }
        ]
      },
      config: {
        // IMPORTANT: Disable safety filters. Gym photos (skin, sweat, metal equipment) 
        // often trigger false positives in default safety settings.
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        ]
      }
    });

    const text = response.text;
    if (text) {
      try {
        // Robust JSON extraction: Find the first '{' and the last '}'
        const firstOpen = text.indexOf('{');
        const lastClose = text.lastIndexOf('}');
        
        if (firstOpen !== -1 && lastClose !== -1) {
          const jsonString = text.substring(firstOpen, lastClose + 1);
          return JSON.parse(jsonString);
        } else {
          // Fallback simple clean if structure not found (rare)
          const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
          return JSON.parse(cleanText);
        }
      } catch (e) {
        console.error("JSON parse error:", e);
        console.log("Raw text received:", text);
        throw new Error("Não foi possível entender o formato do treino na imagem.");
      }
    }
    throw new Error("A IA não retornou nenhum texto.");
  } catch (error: any) {
    console.error("Error scanning workout:", error);
    throw error;
  }
};
