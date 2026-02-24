'use client';

import { useState, useEffect } from 'react';
import { FileUpload } from '@/components/file-upload';
import { processReceipts } from '@/app/actions';
import { useRouter } from 'next/navigation';
import { useReceipts } from '@/app/context/receipt-context';
import { useAuth } from '@/app/context/auth-context';
import { ReceiptData } from '@/lib/types';

export default function Home() {
  const [acceptedFiles, setAcceptedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const receipts = useReceipts();
  const { isAuthenticated, isLoading, logout, user } = useAuth();

  // Redirect if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  const handleFilesAccepted = (files: File[]) => {
    setAcceptedFiles(files);
  };

  const handleProcessReceipts = async () => {
    if (acceptedFiles.length === 0) {
      alert('Please upload at least one receipt image.');
      return;
    }

    setLoading(true);
    setError(null);
    setProcessedCount(0);
    setTotalCount(acceptedFiles.length);

    try {
      // Process in batches of 4 for parallelism + live progress
      const BATCH_SIZE = 4;
      const allProcessedData: ReceiptData[] = [];
      const allRawResponses: string[] = [];

      for (let i = 0; i < acceptedFiles.length; i += BATCH_SIZE) {
        const batch = acceptedFiles.slice(i, i + BATCH_SIZE);
        const result = await processReceipts(batch);
        allProcessedData.push(...result.processedData);
        allRawResponses.push(...result.rawResponses);
        setProcessedCount(Math.min(i + BATCH_SIZE, acceptedFiles.length));
      }

      // Store in context and navigate to verify page
      receipts.setProcessedData(allProcessedData);
      receipts.setUploadedFiles(acceptedFiles);
      const urls = acceptedFiles.map((f) => URL.createObjectURL(f));
      receipts.setFileUrls(urls);

      // Auto-navigate to verification view
      router.push('/verify');
    } catch (e: unknown) {
      console.error('Error processing receipts:', e);
      if (e instanceof Error) {
        setError(e.message || 'Failed to process receipts.');
      } else {
        setError('Failed to process receipts.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  if (isLoading) {
    return <div className="flex min-h-screen items-center justify-center text-lg">Loading...</div>;
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 text-slate-900">
      <header className="w-full backdrop-blur-sm bg-white/80 dark:bg-slate-900/80 border-b border-slate-200/50 dark:border-slate-700/50 px-3 sm:px-6 py-3 sm:py-4 flex justify-between items-center sticky top-0 z-50" style={{ paddingTop: `max(0.75rem, env(safe-area-inset-top, 0px))` }}>
        <div className="flex items-center space-x-2 sm:space-x-3">
          <img src="/thakral-one-logo.png" alt="Thakral One" className="h-7 sm:h-8 object-contain" />
          <div className="h-6 w-px bg-slate-300 dark:bg-slate-600 hidden sm:block" />
          <h1 className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-slate-800 to-slate-600 dark:from-slate-100 dark:to-slate-300 bg-clip-text text-transparent">
            SmartScan
          </h1>
        </div>
        <div className="flex items-center space-x-2 sm:space-x-4">
          {user && (
            <span className="text-sm text-slate-500 dark:text-slate-400 hidden sm:inline">
              {user.name} <span className="text-xs text-slate-400">({user.email})</span>
            </span>
          )}
          <button
            onClick={handleLogout}
            className="px-3 sm:px-5 py-2 sm:py-2.5 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white text-sm sm:text-base font-medium rounded-xl transition-all duration-300 transform hover:scale-105 shadow-lg hover:shadow-xl"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="container mx-auto px-3 sm:px-6 py-6 sm:py-12 space-y-6 sm:space-y-12 max-w-6xl">
        {/* Compact Hero Section */}
        <section className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent mb-3">
            Smart Document Intelligence
          </h2>
          <p className="text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
            Powered by ML-driven OCR and AI to extract, verify, and organize your receipts instantly.
          </p>
        </section>

        {/* Compact Upload & Process Section */}
        <section className="max-w-4xl mx-auto">
          <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm rounded-3xl border border-slate-200/50 dark:border-slate-700/50 p-4 sm:p-6 shadow-xl">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">

              {/* Upload Zone */}
              <div className="lg:col-span-2">
                <FileUpload onFilesAccepted={handleFilesAccepted} />
              </div>

              {/* Process Button & Status */}
              <div className="flex flex-col items-center space-y-4">
                <button
                  onClick={handleProcessReceipts}
                  className="w-full px-4 sm:px-6 py-3 sm:py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-2xl transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 shadow-lg hover:shadow-xl"
                  disabled={loading || acceptedFiles.length === 0}
                >
                  {loading ? (
                    <div className="flex flex-col items-center justify-center space-y-1">
                      <div className="flex items-center space-x-2">
                        <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>{processedCount}/{totalCount}</span>
                      </div>
                      {/* Progress bar */}
                      <div className="w-full bg-white/20 rounded-full h-1.5">
                        <div
                          className="bg-white rounded-full h-1.5 transition-all duration-500 ease-out"
                          style={{ width: `${totalCount > 0 ? (processedCount / totalCount) * 100 : 0}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center space-x-2">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      <span>Process Receipts</span>
                    </div>
                  )}
                </button>

                {/* File Count Badge */}
                {acceptedFiles.length > 0 && (
                  <div className="bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-full text-sm font-medium">
                    {acceptedFiles.length} file{acceptedFiles.length !== 1 ? 's' : ''} ready
                  </div>
                )}
              </div>
            </div>

            {/* Error Display */}
            {error && (
              <div className="mt-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl p-3">
                <div className="flex items-center space-x-2">
                  <div className="w-6 h-6 bg-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                    <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <p className="text-red-700 dark:text-red-300 text-sm font-medium">{error}</p>
                </div>
              </div>
            )}
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="w-full py-4 text-center border-t border-slate-200/50 dark:border-slate-700/50 bg-white/40 dark:bg-slate-900/40">
        <p className="text-xs text-slate-400 dark:text-slate-500">
          &copy; {new Date().getFullYear()} Thakral One. All rights reserved. Developed by{' '}
          <a
            href="https://www.thakralone.com/contact/?countries=australia"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 font-medium transition-colors"
          >
            Hussein Srour
          </a>
          {' '}&mdash;{' '}
          <a
            href="https://www.thakralone.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 font-medium transition-colors"
          >
            Thakral One
          </a>
        </p>
      </footer>
    </div>
  );
}
