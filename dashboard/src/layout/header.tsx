import { Shield } from 'lucide-react';

export function Header() {
  return (
    <header className="text-center">
      <div className="mb-2 flex items-center justify-center gap-2">
        <Shield className="h-8 w-8 text-cyan-400" />
        <h1 className="bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400 bg-clip-text text-4xl font-bold tracking-tight text-transparent">
          QLocate
        </h1>
      </div>
      <p className="text-sm text-zinc-500">
        Post-Quantum Migration Engine
      </p>
    </header>
  );
}
