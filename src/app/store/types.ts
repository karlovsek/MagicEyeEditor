import type { StateCreator } from 'zustand';
import type { MaskSlice } from './maskSlice';
import type { RenderSlice } from './renderSlice';
import type { UiSlice } from './uiSlice';
import type { SettingsSlice } from './settingsSlice';

export type AppState = MaskSlice & RenderSlice & UiSlice & SettingsSlice;

export type SliceCreator<T> = StateCreator<AppState, [], [], T>;
