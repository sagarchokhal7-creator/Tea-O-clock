import React from 'react';
import { Check } from 'lucide-react';

interface CheckoutStepsProps {
  currentStep: 1 | 2 | 3;
}

const STEPS = [
  { step: 1, label: 'Cart' },
  { step: 2, label: 'Details' },
  { step: 3, label: 'Confirm' },
] as const;

export const CheckoutSteps: React.FC<CheckoutStepsProps> = ({ currentStep }) => {
  return (
    <nav aria-label="Checkout progress" className="w-full">
      <ol className="flex items-center justify-between max-w-md mx-auto sm:mx-0 gap-2">
        {STEPS.map((item, idx) => {
          const isCompleted = currentStep > item.step;
          const isActive = currentStep === item.step;

          return (
            <React.Fragment key={item.step}>
              <li className="flex items-center gap-2 shrink-0">
                <span
                  aria-current={isActive ? 'step' : undefined}
                  className={`w-7 h-7 rounded-xl text-xs font-bold flex items-center justify-center transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isActive
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" /> : item.step}
                </span>
                <span
                  className={`text-xs sm:text-sm font-semibold ${
                    isActive
                      ? 'text-zinc-950 dark:text-white'
                      : isCompleted
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {item.label}
                </span>
              </li>

              {idx < STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`h-0.5 flex-1 rounded-xl ${
                    currentStep > item.step
                      ? 'bg-emerald-500'
                      : 'bg-zinc-200 dark:bg-zinc-800'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
};
