'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GithubIcon } from './ui-tokens';

export function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Hide landing floating navbar when inside the full-screen dashboard app or auth pages
  if (
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/sign-in') ||
    pathname?.startsWith('/sign-up')
  ) {
    return null;
  }

  const navLinks = [
    { href: '/#features', label: 'Features' },
    { href: '/#workflow', label: 'Workflow' },
    { href: '/#about', label: 'About' },
    { href: '/#faq', label: 'FAQ' },
  ];

  return (
    <header className="sticky top-0 z-50 bg-bg-page border-b border-zinc-800/80">
      <div className="section-shell relative">
        <div className="h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.svg"
              alt="Git for Prompts Logo"
              width={28}
              height={28}
              className="w-7 h-7 rounded-md shrink-0"
            />
            <span className="type-small font-semibold text-zinc-100">
              Git for Prompts
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="type-small text-zinc-400 hover:text-zinc-100 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden sm:block">
              <a
                href="https://github.com/kwakhare5/Git-for-Prompts"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                <GithubIcon className="w-4 h-4 text-zinc-500" />
                <span>GitHub</span>
              </a>
            </div>

            <Link
              href="/dashboard"
              className="btn-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              Open dashboard
            </Link>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle mobile menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav"
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              {mobileMenuOpen ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile menu — flat panel under the bar */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav"
            className="md:hidden absolute inset-x-4 top-full mt-2 rounded-xl border border-zinc-800 bg-bg-card p-2"
          >
            <nav className="flex flex-col">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] px-3 flex items-center type-small text-zinc-300 hover:text-zinc-100 rounded-md hover:bg-bg-panel transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="border-t border-zinc-800/80 mt-2 pt-2">
              <a
                href="https://github.com/kwakhare5/Git-for-Prompts"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 flex items-center gap-2 type-small text-zinc-300 hover:text-zinc-100 rounded-md hover:bg-bg-panel transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                <GithubIcon className="w-4 h-4 text-zinc-500" />
                <span>GitHub</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
