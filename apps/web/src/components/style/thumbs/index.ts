import type { StyleId } from "@aipilot/protocol";
import type { ComponentType } from "react";
import { HandDrawnSketchThumb } from "./hand_drawn_sketch";
import { DoodleThumb } from "./doodle";
import { FlatVectorThumb } from "./flat_vector";
import { ComicStripThumb } from "./comic_strip";
import { IsometricThumb } from "./isometric";
import { Anim2dThumb } from "./anim_2d";
import { Anim3dThumb } from "./anim_3d";
import { WhiteboardThumb } from "./whiteboard";
import { MotionGraphicsThumb } from "./motion_graphics";
import { KineticTypographyThumb } from "./kinetic_typography";
import { StopMotionThumb } from "./stop_motion";
import { Parallax25dThumb } from "./parallax_25d";
import { FlowchartThumb } from "./flowchart";
import { MindMapThumb } from "./mind_map";
import { SystemArchitectureThumb } from "./system_architecture";
import { SequenceThumb } from "./sequence";
import { HierarchyTreeThumb } from "./hierarchy_tree";
import { VennThumb } from "./venn";
import { JourneyMapThumb } from "./journey_map";
import { InfographicThumb } from "./infographic";
import { DataVizThumb } from "./data_viz";
import { TimelineThumb } from "./timeline";
import { DashboardThumb } from "./dashboard";
import { BeforeAfterThumb } from "./before_after";
import { InteractiveSimulationThumb } from "./interactive_simulation";
import { StepInteractiveThumb } from "./step_interactive";
import { Interactive3dModelThumb } from "./interactive_3d_model";
import { ArVrThumb } from "./ar_vr";
import { PhotorealisticCinematicThumb } from "./photorealistic_cinematic";
import { MixedMediaThumb } from "./mixed_media";
import { AnimatedArchitectureThumb } from "./animated_architecture";
import { AnimatedFlowchartThumb } from "./animated_flowchart";
import { AnimatedInfographicThumb } from "./animated_infographic";
import { Exploded3dThumb } from "./exploded_3d";
import { HybridStorytellingThumb } from "./hybrid_storytelling";
import type { StyleThumbProps } from "./types";

/**
 * One drawing per catalog id (1.7b).
 *
 * `Record<StyleId, ...>` rather than a lookup that can miss: a new style in the catalog is a
 * compile error here until someone draws it, which is the only way 35 thumbnails stay 35.
 */
export const STYLE_THUMBS: Record<StyleId, ComponentType<StyleThumbProps>> = {
  hand_drawn_sketch: HandDrawnSketchThumb,
  doodle: DoodleThumb,
  flat_vector: FlatVectorThumb,
  comic_strip: ComicStripThumb,
  isometric: IsometricThumb,
  anim_2d: Anim2dThumb,
  anim_3d: Anim3dThumb,
  whiteboard: WhiteboardThumb,
  motion_graphics: MotionGraphicsThumb,
  kinetic_typography: KineticTypographyThumb,
  stop_motion: StopMotionThumb,
  parallax_25d: Parallax25dThumb,
  flowchart: FlowchartThumb,
  mind_map: MindMapThumb,
  system_architecture: SystemArchitectureThumb,
  sequence: SequenceThumb,
  hierarchy_tree: HierarchyTreeThumb,
  venn: VennThumb,
  journey_map: JourneyMapThumb,
  infographic: InfographicThumb,
  data_viz: DataVizThumb,
  timeline: TimelineThumb,
  dashboard: DashboardThumb,
  before_after: BeforeAfterThumb,
  interactive_simulation: InteractiveSimulationThumb,
  step_interactive: StepInteractiveThumb,
  interactive_3d_model: Interactive3dModelThumb,
  ar_vr: ArVrThumb,
  photorealistic_cinematic: PhotorealisticCinematicThumb,
  mixed_media: MixedMediaThumb,
  animated_architecture: AnimatedArchitectureThumb,
  animated_flowchart: AnimatedFlowchartThumb,
  animated_infographic: AnimatedInfographicThumb,
  exploded_3d: Exploded3dThumb,
  hybrid_storytelling: HybridStorytellingThumb,
};

export type { StyleThumbProps } from "./types";
