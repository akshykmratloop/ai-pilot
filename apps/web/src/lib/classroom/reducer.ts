import type { ClassroomAction } from "./reducer.actions";
import { abandonPendingVisuals, reduceBoardItem, reduceBoardItemFailed } from "./reducer.board";
import { chatFromHistory, chatWith } from "./reducer.chat";
import { reducePlan, reducePlanStep } from "./reducer.plan";
import { carriesPlan, type ClassroomState } from "./types";

export function initialClassroomState(): ClassroomState {
  return {
    phase: "idle",
    lessonId: null,
    topic: "",
    level: "primary",
    lesson: null,
    planComplete: false,
    pendingAdvance: false,
    visuals: {},
    currentStep: 0,
    answer: null,
    resumePhase: "teaching",
    chat: [],
    error: null,
    streaming: false,
    lang: "en",
    langChip: null,
  };
}

// Re-export actions for convenience
export { actions } from "./reducer.actions";

function resumePhaseFor(state: ClassroomState): ClassroomState["resumePhase"] {
  if (state.phase === "answering") return state.resumePhase;
  return state.phase === "finished" ? "finished" : "teaching";
}

export function classroomReducer(state: ClassroomState, action: ClassroomAction): ClassroomState {
  switch (action.type) {
    case "stream_started":
      return { ...state, streaming: true, phase: state.lesson ? state.phase : "planning" };

    case "stream_ended":
      return { ...state, streaming: false };

    // Nothing has been planned yet, so the phase stays "planning"; what changes is that the
    // board now has a real title to write instead of a placeholder.
    case "plan_started":
      return {
        ...state,
        lessonId: action.lessonId,
        topic: action.topic,
        level: action.level,
        // The server's answer, not the picker's: a resumed lesson is in the language it was
        // taught in, whatever the cookie says.
        lang: action.lang,
      };

    case "plan_step":
      return reducePlanStep(state, action.step);

    case "plan":
      return reducePlan(state, action.plan);

    case "board_item":
      return reduceBoardItem(state, action.item);

    case "board_item_failed":
      return reduceBoardItemFailed(state, action.visualId, action.stepIndex, action.origin);

    case "answer": {
      // No id yet: the server mints one when it starts drawing, and says so in `board_item*`.
      const visual = action.hasVisual ? { state: "pending" as const, visualId: null } : null;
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

      // The stream that owed the unfinished pictures has died, so they are never arriving. Only
      // a stream that carries a plan opened them, which is why an answer's failure leaves a
      // still-running lesson's board alone.
      const base = carriesPlan(action.kind) ? abandonPendingVisuals(state) : state;
      return {
        ...base,
        answer: null,
        phase: state.phase === "answering" ? state.resumePhase : state.phase,
        chat: chatWith(state.chat, "teacher", action.message),
      };
    }

    case "student_asked":
      return {
        ...state,
        phase: state.lesson ? "answering" : state.phase,
        resumePhase: resumePhaseFor(state),
        chat: chatWith(state.chat, "student", action.question),
      };

    case "goto": {
      if (!state.lesson) return state;
      const clamped = Math.max(0, Math.min(action.index, state.lesson.steps.length - 1));
      const phase = state.phase === "finished" ? "teaching" : state.phase;
      return { ...state, currentStep: clamped, phase, pendingAdvance: false };
    }

    case "next": {
      if (!state.lesson) return state;
      const isAtEnd = state.currentStep >= state.lesson.steps.length - 1;
      if (!isAtEnd) {
        return { ...state, currentStep: state.currentStep + 1, pendingAdvance: false };
      }
      // The narration advances by itself when a step ends, so a one-step partial lesson
      // would otherwise declare the class finished before the plan had even arrived.
      if (!state.planComplete) return { ...state, pendingAdvance: true };
      return { ...state, phase: "finished" };
    }

    case "previous": {
      if (!state.lesson) return state;
      const newStep = Math.max(0, state.currentStep - 1);
      const phase = state.phase === "finished" ? "teaching" : state.phase;
      return { ...state, currentStep: newStep, phase, pendingAdvance: false };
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
      return { ...state, answer: null, phase: state.resumePhase };
    }

    case "request_failed": {
      if (!state.lesson) {
        return {
          ...state,
          phase: "error",
          error: { code: action.code, message: action.userMessage },
        };
      }
      // Same rule as `error`, and the reason `kind` is carried at all: a failed question must not
      // blank a lesson stream that is still mid-flight on its own AbortController.
      const base = carriesPlan(action.kind) ? abandonPendingVisuals(state) : state;
      return {
        ...base,
        answer: null,
        phase: state.phase === "answering" ? state.resumePhase : state.phase,
        chat: chatWith(state.chat, "teacher", action.userMessage),
      };
    }

    case "reset":
      return initialClassroomState();

    /* The transcript of a resumed class, and nothing else about it. Replacing rather than
       appending is what makes a second run of the resume hook harmless. */
    case "chat_restored":
      return { ...state, chat: chatFromHistory(action.history) };

    default:
      return state;
  }
}
