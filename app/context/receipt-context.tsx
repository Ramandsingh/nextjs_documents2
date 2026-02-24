'use client';

import { createContext, useContext, useState, ReactNode } from 'react';
import { ReceiptData } from '@/lib/types';

interface ReceiptContextType {
  processedData: ReceiptData[];
  setProcessedData: (data: ReceiptData[]) => void;
  uploadedFiles: File[];
  setUploadedFiles: (files: File[]) => void;
  fileUrls: string[];
  setFileUrls: (urls: string[]) => void;
}

const ReceiptContext = createContext<ReceiptContextType | null>(null);

export function ReceiptProvider({ children }: { children: ReactNode }) {
  const [processedData, setProcessedData] = useState<ReceiptData[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [fileUrls, setFileUrls] = useState<string[]>([]);

  return (
    <ReceiptContext.Provider
      value={{
        processedData,
        setProcessedData,
        uploadedFiles,
        setUploadedFiles,
        fileUrls,
        setFileUrls,
      }}
    >
      {children}
    </ReceiptContext.Provider>
  );
}

export function useReceipts() {
  const context = useContext(ReceiptContext);
  if (!context) {
    throw new Error('useReceipts must be used within a ReceiptProvider');
  }
  return context;
}
