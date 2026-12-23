"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  leftIcon?: React.ReactNode;
}

export default function PasswordInput({
  leftIcon,
  className = "",
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative w-full">
      {leftIcon && (
        <span className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none">
          {leftIcon}
        </span>
      )}
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`${leftIcon ? "pl-11" : "pl-4"} pr-11 ${className}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#E8D8B8]/40 hover:text-[#C59A4A] transition-colors"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
