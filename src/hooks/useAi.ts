import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  chatWithDocumentAi,
  explainQuestionWithAi,
  extractGlossaryWithAi,
  generateAiQuestions,
  generateFlashcardsWithAi,
  generateMindmapWithAi,
  getAiStudySuggestions,
  summarizeChapterWithAi,
} from '@/services/aiService';
import { questionKeys } from './useQuestions';

export function useAiAssistant() {
  const qc = useQueryClient();

  const generateQuestions = useMutation({
    mutationFn: generateAiQuestions,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: questionKeys.all });
    },
  });

  const explainQuestion = useMutation({
    mutationFn: explainQuestionWithAi,
  });

  const summarizeChapter = useMutation({
    mutationFn: summarizeChapterWithAi,
  });

  const generateFlashcards = useMutation({
    mutationFn: generateFlashcardsWithAi,
  });

  const generateMindmap = useMutation({
    mutationFn: generateMindmapWithAi,
  });

  const extractGlossary = useMutation({
    mutationFn: extractGlossaryWithAi,
  });

  const chatDocument = useMutation({
    mutationFn: chatWithDocumentAi,
  });

  const studySuggestions = useMutation({
    mutationFn: (subjectId?: string) => getAiStudySuggestions(subjectId),
  });

  return {
    generateQuestions,
    explainQuestion,
    summarizeChapter,
    generateFlashcards,
    generateMindmap,
    extractGlossary,
    chatDocument,
    studySuggestions,
  };
}
