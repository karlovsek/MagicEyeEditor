import type { StateCreator } from 'zustand';
import type { MaskSlice } from './maskSlice';
import type { RenderSlice } from './renderSlice';
import type { UiSlice } from './uiSlice';

export type AppState = MaskSlice & RenderSlice & UiSlice;

export type SliceCreator<T> = StateCreator<AppState, [], [], T>;
