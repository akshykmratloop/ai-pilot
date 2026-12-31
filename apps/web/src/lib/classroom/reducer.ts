import { ANSWER_VISUAL_INDEX } from "@aipilot/protocol";
import type { ClassroomAction } from "./reducer.actions";
import { chatWith } from "./reducer.chat";
import type { ClassroomState, VisualSlot } from "./types";

export function initialClassroomState(): ClassroomState {
  return {
    phase: "idle",
    topic: "",
    level: "primary",
    lesson: null,
    visuals: {},
    currentStep: 0,
    answer: null,
    chat: [],
    error: null,
    streaming: false,
  };
}

// Re-export actions for convenience
export { actions } from "./reducer.actions";

export function classroomReducer(state: ClassroomState, action: ClassroomAction): ClassroomState {
  switch (action.type) {
    case "stream_started":
      return { ...state, streaming: true, phase: state.lesson ? state.phase : "planning" };

    case "stream_ended":
      return { ...state, streaming: false };

    case "plan": {
      const visuals: Record<number, VisualSlot> = {};
      for (const step of action.plan.steps) {
        visuals[step.index] = { state: "pending" };
      }
      return {
        ...state,
        lesson: action.plan,
        visuals,
        currentStep: 0,
        phase: "teaching",
        answer: null,
        chat: [],
        error: null,
      };
    }

    case "step_visual": {
      if (action.stepIndex === ANSWER_VISUAL_INDEX) {
        // This visual belongs to the answer
        if (state.answer) {
          return {
            ...state,
            answer: { ...state.answer, visual: action.visual },
          };
        }
        return state;
      }

      // This visual belongs to a lesson step (requires a lesson)
      if (!state.lesson) return state;

      return {
        ...state,
        visuals: {
          ...state.visuals,
          [action.stepIndex]: action.visual,
        },
      };
    }

    case "answer": {
      const visual = action.hasVisual ? { state: "pending" as const } : null;
      return {
        ...state,
        answer: {
          narration: action.narration,
          caption: action.caption,
          insertAfterStep: action.insertAfterStep,
          visual,
        },
        phase: "answering",
        chat: chatWith(state.chat, "teacher", action.narration),
      };
    }

    case "done":
      return { ...state, streaming: false };

    case "error": {
      if (!state.lesson) {
        // No lesson yet; show error phase
        return {
          ...state,
          phase: "error",
          error: { code: action.code, message: action.message },
        };
      }

      return {
        ...state,
        answer: null,
        phase: state.phase === "answering" ? "teaching" : state.phase,
        chat: chatWith(state.chat, "teacher", action.message),
      };
    }

    case "student_asked":
      return {
        ...state,
        phase: state.lesson ? "answering" : state.phase,
        chat: chatWith(state.chat, "student", action.question),
      };

    case "goto": {
      if (!state.lesson) return state;
      const clamped = Math.max(0, Math.min(action.index, state.lesson.steps.length - 1));
      return { ...state, currentStep: clamped };
    }

    case "next": {
      if (!state.lesson) return state;
      const isAtEnd = state.currentStep >= state.lesson.steps.length - 1;
      if (isAtEnd) {
        return { ...state, phase: "finished" };
      }
      return { ...state, currentStep: state.currentStep + 1 };
    }

    case "previous": {
      if (!state.lesson) return state;
      const newStep = Math.max(0, state.currentStep - 1);
      const phase = state.phase === "finished" ? "teaching" : state.phase;
      return { ...state, currentStep: newStep, phase };
    }

    case "pause": {
      if (state.phase !== "teaching") return state;
      return { ...state, phase: "paused" };
    }

    case "resume": {
      if (state.phase !== "paused") return state;
      return { ...state, phase: "teaching" };
    }

    case "answer_finished": {
      return { ...state, answer: null, phase: "teaching" };
    }

    case "request_failed": {
      if (!state.lesson) {
        return {
          ...state,
          phase: "error",
          error: { code: action.code, message: action.userMessage },
        };
      }
      return {
        ...state,
        answer: null,
        phase: state.phase === "answering" ? "teaching" : state.phase,
        chat: chatWith(state.chat, "teacher", action.userMessage),
      };
    }

    case "reset":
      return initialClassroomState();

    default:
      return state;
  }
}
