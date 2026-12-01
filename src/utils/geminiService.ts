export interface FlashcardItem {
  front: string;
  back: string;
}

export interface QuizQuestion {
  question: string;
  type: 'mcq' | 'short';
  options?: string[];
  answer: string;
  explanation: string;
}

export type AiTaskMode = 'summary' | 'concept_note' | 'flashcards' | 'quiz';

export async function runGeminiStudyTask(params: {
  apiKey: string;
  mode: AiTaskMode;
  textContext: string;
  imageDataUrl?: string | null;
}): Promise<string> {
  const { apiKey, mode, textContext, imageDataUrl } = params;
  if (!apiKey.trim()) {
    throw new Error('설정에서 Google Gemini API Key를 먼저 입력해주세요.');
  }

  const prompts: Record<AiTaskMode, string> = {
    summary:
      '다음 학습 자료(텍스트 또는 이미지)의 핵심 내용을 한국어로 명확하고 구조화된 불릿 포인트로 요약해주세요.',
    concept_note:
      '다음 학습 자료를 바탕으로 시험 대비용 핵심 개념 정리 노트를 한국어로 작성해주세요. 노트에 바로 붙여넣기 좋게 간결한 제목과 핵심 포인트 형식으로 작성하세요.',
    flashcards:
      '다음 학습 자료를 바탕으로 암기용 플래시카드 5~8개를 생성하세요. 반드시 순수 JSON 배열 형식으로만 응답하세요: [{"front": "질문 또는 용어", "back": "정답 또는 설명"}]',
    quiz:
      '다음 학습 자료를 바탕으로 실전 퀴즈 5문제(객관식 3문제, 단답형 2문제)를 출제하세요. 반드시 순수 JSON 배열 형식으로만 응답하세요: [{"question": "문제", "type": "mcq"|"short", "options": ["보기1","보기2","보기3","보기4"], "answer": "정답", "explanation": "해설"}]',
  };

  const parts: any[] = [{ text: `${prompts[mode]}\n\n[학습 자료]\n${textContext || '(이미지 참고)'}` }];

  if (imageDataUrl && imageDataUrl.includes(',')) {
    const [meta, base64] = imageDataUrl.split(',');
    const mimeMatch = meta.match(/data:(.*?);base64/);
    parts.push({
      inline_data: {
        mime_type: mimeMatch ? mimeMatch[1] : 'image/png',
        data: base64,
      },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0.3 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API 호출 실패 (${res.status}): ${errText.slice(0, 180)}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API 응답이 비어 있습니다.');
  return text;
}

export function extractJsonArray<T>(raw: string): T[] {
  const cleaned = raw.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1) {
    throw new Error('AI 응답에서 JSON 배열을 찾을 수 없습니다.');
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as T[];
}
