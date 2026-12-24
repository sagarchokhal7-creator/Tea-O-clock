import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';

interface CheckoutStepsProps {
  currentStep: 1 | 2 | 3;
}

const STEPS = [
  { step: 1, label: 'Cart', path: '/cart' },
  { step: 2, label: 'Details', path: '/checkout' },
  { step: 3, label: 'Confirm', path: null },
] as const;

export const CheckoutSteps: React.FC<CheckoutStepsProps> = ({ currentStep }) => {
  return (
    <nav aria-label="Checkout progress" className="w-full">
      <ol className="flex items-center justify-between max-w-md mx-auto sm:mx-0 gap-2">
        {STEPS.map((item, idx) => {
          const isCompleted = currentStep > item.step;
          const isActive = currentStep === item.step;
          // Allow navigating back to completed steps before confirmation (currentStep < 3),
          // and navigating forward from Cart (step 1) to Details (step 2).
          const canNavigate =
            item.path !== null &&
            ((currentStep < 3 && isCompleted) || (currentStep === 1 && item.step === 2));

          const stepContent = (
            <>
              <span
                aria-current={isActive ? 'step' : undefined}
                className={`w-7 h-7 rounded-xl text-xs font-bold flex items-center justify-center transition-colors shrink-0 ${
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
                className={`text-xs sm:text-sm font-semibold transition-colors ${
                  isActive
                    ? 'text-zinc-950 dark:text-white'
                    : isCompleted
                    ? 'text-emerald-700 dark:text-emerald-400 group-hover:underline'
                    : canNavigate
                    ? 'text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-950 dark:group-hover:text-white group-hover:underline'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {item.label}
              </span>
            </>
          );

          return (
            <React.Fragment key={item.step}>
              <li className="flex items-center shrink-0">
                {canNavigate && item.path ? (
                  <Link
                    to={item.path}
                    aria-label={
                      isCompleted
                        ? `Go back to step ${item.step}: ${item.label}`
                        : `Continue to step ${item.step}: ${item.label}`
                    }
                    className="group min-h-[44px] px-2 -mx-2 rounded-xl flex items-center gap-2 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 transition-colors"
                  >
                    {stepContent}
                  </Link>
                ) : (
                  <div className="min-h-[44px] flex items-center gap-2">
                    {stepContent}
                  </div>
                )}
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
