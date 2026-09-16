import type { StateCreator } from 'zustand';
import type { MaskSlice } from './maskSlice';
import type { RenderSlice } from './renderSlice';
import type { UiSlice } from './uiSlice';
import type { SettingsSlice } from './settingsSlice';
import type { LibrarySlice } from './librarySlice';
import type { ProjectsSlice } from './projectsSlice';

export type AppState = MaskSlice & RenderSlice & UiSlice & SettingsSlice & LibrarySlice & ProjectsSlice;

export type SliceCreator<T> = StateCreator<AppState, [], [], T>;
