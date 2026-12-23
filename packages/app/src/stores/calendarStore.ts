import { create } from "zustand";

interface CalendarState {
  selectedDate: Date;
  currentMonth: Date;
  setSelectedDate: (date: Date) => void;
  setCurrentMonth: (month: Date) => void;
  goToPrevMonth: () => void;
  goToNextMonth: () => void;
  goToToday: () => void;
}

/**
 * Moving the month also moves the selected day into it (today if it is that month, else the 1st),
 * so the day plan never shows a date that is not on screen.
 */
function monthAt(current: Date, delta: number): { currentMonth: Date; selectedDate: Date } {
  const month = new Date(current.getFullYear(), current.getMonth() + delta, 1);
  const today = new Date();
  const isThisMonth = today.getFullYear() === month.getFullYear() && today.getMonth() === month.getMonth();
  return { currentMonth: month, selectedDate: isThisMonth ? today : month };
}

export const useCalendarStore = create<CalendarState>((set) => ({
  selectedDate: new Date(),
  currentMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  setSelectedDate: (date: Date) => set({ selectedDate: date }),
  setCurrentMonth: (month: Date) => set({ currentMonth: month }),
  goToPrevMonth: () => set((state) => monthAt(state.currentMonth, -1)),
  goToNextMonth: () => set((state) => monthAt(state.currentMonth, 1)),
  goToToday: () =>
    set({ selectedDate: new Date(), currentMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1) }),
}));
