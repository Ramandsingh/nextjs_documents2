'use server';

interface ReceiptData {
  store_name: string;
  country: string;
  receipt_type: string;
  address: string;
  datetime: string;
  currency: string;
  sub_total_amount: number | 'unknown';
  total_price: number;
  total_discount: number;
  all_items_price_with_tax: boolean | 'unknown';
  payment_method: 'card' | 'cash' | 'unknown';
  rounding: number;
  tax: number;
  taxes_not_included_sum: number;
  tips: number;
  items: Array<{
    name: string;
    quantity: number;
    measurement_unit: string;
    total_price_without_discount: number;
    unit_price: number;
    total_price_with_discount: number;
    discount: number;
    category: string;
    item_price_with_tax: boolean | 'True' | 'False';
  }>;
  taxs_items: Array<{
    tax_name: string;
    percentage: number;
    tax_from_amount: number;
    tax: number;
    total: number;
    tax_included: boolean | 'True' | 'False';
  }>;
}

export async function processReceipts(
  files: File[]
): Promise<{ processedData: ReceiptData[]; rawResponses: string[] }> {
  console.log('Server Action: processReceipts started.');

  const PYTHON_SERVICE_URL = process.env.PYTHON_SERVICE_URL || 'http://localhost:8001';

  // Convert files to base64 payloads
  const images = await Promise.all(
    files.map(async (file) => {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      return {
        base64,
        mime_type: file.type || 'image/jpeg',
        filename: file.name,
      };
    })
  );

  console.log(`Server Action: Sending ${images.length} image(s) in parallel to Python service at ${PYTHON_SERVICE_URL}`);

  try {
    // Process images in batches of MAX_CONCURRENT to avoid overwhelming the service
    const MAX_CONCURRENT = 8;
    const results: { processedData: ReceiptData[]; rawResponses: string[] }[] = [];

    for (let i = 0; i < images.length; i += MAX_CONCURRENT) {
      const batch = images.slice(i, i + MAX_CONCURRENT);
      const batchResults = await Promise.all(
        batch.map(async (image) => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 180_000); // 3 min per image

          try {
            const response = await fetch(`${PYTHON_SERVICE_URL}/api/process-receipts`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ images: [image] }),
              signal: controller.signal,
            });
            clearTimeout(timeout);

            if (!response.ok) {
              const errorText = await response.text();
              console.error('Server Action: Python service error for %s:', image.filename, response.status, errorText);
              throw new Error(`Receipt processing service error (${response.status}): ${errorText}`);
            }

            return await response.json() as { processedData: ReceiptData[]; rawResponses: string[] };
          } finally {
            clearTimeout(timeout);
          }
        })
      );
      results.push(...batchResults);
    }

    // Merge all individual results in order
    const processedData = results.flatMap((r) => r.processedData);
    const rawResponses = results.flatMap((r) => r.rawResponses);

    console.log(`Server Action: processReceipts finished. Processed ${processedData.length} receipts.`);
    return { processedData, rawResponses };
  } catch (error) {
    if (error instanceof TypeError && (error as Error).message.includes('fetch')) {
      console.error('Server Action: Cannot connect to Python receipt processing service. Is it running?');
      throw new Error(
        'Cannot connect to receipt processing service. Please start it with: ' +
        'cd receipt-processor && pip install -r requirements.txt && uvicorn main:app --port 8000 --reload'
      );
    }
    throw error;
  }
}
