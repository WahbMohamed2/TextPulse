import { useEffect, useRef, useState } from 'react';
import { Upload, Copy, Check, Scan, FileText } from 'lucide-react';

type Mode = 'full_page' | 'text_spotting';

interface BoundingBox {
  bbox_2d: number[];
  text_content: string;
}

interface OCRResponse {
  text?: string;
  bounding_boxes?: BoundingBox[];
  boxes?: BoundingBox[];
  annotated_image?: string;
}

function App() {
  const [mode, setMode] = useState<Mode>('full_page');
  const [image, setImage] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<OCRResponse | null>(null);
  const [consoleLog, setConsoleLog] = useState<Array<{ text: string; type: 'info' | 'success' | 'error' }>>([
    { text: '> System initialized', type: 'info' },
    { text: '> Neural OCR engine ready', type: 'success' },
  ]);
  const [copied, setCopied] = useState(false);
  const [showScanning, setShowScanning] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeToggleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    updateModeIndicator();
  }, [mode]);

  const updateModeIndicator = () => {
    const toggle = modeToggleRef.current;
    if (!toggle) return;
    const indicator = toggle.querySelector('.mode-indicator') as HTMLElement;
    const activeTab = toggle.querySelector('.mode-tab.active') as HTMLElement;
    if (indicator && activeTab) {
      const { offsetLeft, offsetWidth } = activeTab;
      indicator.style.left = `${offsetLeft}px`;
      indicator.style.width = `${offsetWidth}px`;
    }
  };

  const addConsoleLog = (text: string, type: 'info' | 'success' | 'error' = 'info') => {
    setConsoleLog(prev => [...prev, { text: `> ${text}`, type }]);
  };

  const handleFileSelect = (file: File) => {
    if (!file.type.startsWith('image/')) {
      addConsoleLog('Error: Please upload an image file', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setImage(dataUrl);
      setImageFile(file);
      setResult(null);
      addConsoleLog(`Image loaded: ${file.name}`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const typewriterEffect = async (text: string, callback: (char: string) => void) => {
    for (let i = 0; i < text.length; i++) {
      callback(text[i]);
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  };

  const drawBoundingBoxes = (annotatedBase64: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
    };
    img.src = `data:image/jpeg;base64,${annotatedBase64}`;
  };

  const handleExtract = async () => {
    if (!imageFile) {
      addConsoleLog('Error: No image uploaded', 'error');
      return;
    }

    setIsProcessing(true);
    setShowScanning(true);
    setResult(null);
    addConsoleLog(`Starting ${mode === 'full_page' ? 'full page OCR' : 'text spotting'}...`, 'info');

    try {
      // ✅ Use FormData — matches FastAPI backend
      const formData = new FormData();
      formData.append('image', imageFile);
      formData.append('mode', mode);

      const response = await fetch('http://localhost:8000/run_ocr', {
        method: 'POST',
        body: formData,
        // ✅ Do NOT set Content-Type header — browser sets it automatically with boundary
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      setTimeout(() => {
        setShowScanning(false);
        setResult(data);

        if (mode === 'full_page' && data.text) {
          addConsoleLog('Text extraction completed', 'success');
          let displayedText = '';
          const resultElement = document.getElementById('typewriter-text');
          if (resultElement) {
            typewriterEffect(data.text, (char) => {
              displayedText += char;
              resultElement.textContent = displayedText;
            });
          }
        } else if (mode === 'text_spotting' && data.annotated_image) {
          // ✅ Backend returns annotated_image (base64) and boxes array
          const boxCount = data.boxes?.length ?? 0;
          addConsoleLog(`Detected ${boxCount} text regions`, 'success');
          drawBoundingBoxes(data.annotated_image);
        }

        setIsProcessing(false);
      }, 1500);

    } catch (error) {
      setShowScanning(false);
      setIsProcessing(false);
      addConsoleLog(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    }
  };

  const handleCopy = () => {
    if (mode === 'full_page' && result?.text) {
      navigator.clipboard.writeText(result.text);
      setCopied(true);
      addConsoleLog('Text copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    } else if (mode === 'text_spotting' && result?.boxes) {
      navigator.clipboard.writeText(JSON.stringify(result.boxes, null, 2));
      setCopied(true);
      addConsoleLog('JSON data copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <div className="noise-overlay" />
      <div className="app-container">
        <aside className="sidebar">
          <h1 className="logo">QWEN VISION OCR</h1>

          <div
            className={`upload-zone ${isDragging ? 'dragging' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="upload-icon" />
            <p className="upload-text">Drag & drop image or click to browse</p>
            <button className="upload-button">SELECT IMAGE</button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              style={{ display: 'none' }}
            />
          </div>

          {image && (
            <div className="image-preview-container">
              <div className="image-preview">
                <img src={image} alt="Preview" />
                <div className="scanline-overlay" />
                {showScanning && <div className="neural-scan" />}
              </div>
              <button
                className="action-button"
                onClick={handleExtract}
                disabled={isProcessing}
              >
                {isProcessing && <span className="loading-spinner" />}
                {mode === 'full_page' ? 'EXTRACT TEXT' : 'SPOT TEXT'}
              </button>
            </div>
          )}
        </aside>

        <main className="main-content">
          <header className="header">
            <div className="mode-toggle" ref={modeToggleRef}>
              <div className="mode-indicator" />
              <button
                className={`mode-tab ${mode === 'full_page' ? 'active' : ''}`}
                onClick={() => {
                  setMode('full_page');
                  setResult(null);
                  addConsoleLog('Switched to Full Page OCR mode', 'info');
                }}
              >
                <FileText size={16} style={{ display: 'inline', marginRight: '0.5rem' }} />
                FULL PAGE OCR
              </button>
              <button
                className={`mode-tab ${mode === 'text_spotting' ? 'active' : ''}`}
                onClick={() => {
                  setMode('text_spotting');
                  setResult(null);
                  addConsoleLog('Switched to Text Spotting mode', 'info');
                }}
              >
                <Scan size={16} style={{ display: 'inline', marginRight: '0.5rem' }} />
                TEXT SPOTTING
              </button>
            </div>
          </header>

          <div className="results-area">
            <div className="results-panel">
              {result ? (
                <>
                  <div className="results-header">
                    <h2 className="results-title mono">
                      {mode === 'full_page' ? 'EXTRACTED TEXT' : 'DETECTED REGIONS'}
                    </h2>
                    <button className="copy-button" onClick={handleCopy}>
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      {copied ? 'COPIED' : 'COPY'}
                    </button>
                  </div>

                  {mode === 'full_page' && result.text && (
                    <div className="results-content" id="typewriter-text">
                      {result.text}
                    </div>
                  )}

                  {mode === 'text_spotting' && (
                    <div className="canvas-container">
                      <canvas ref={canvasRef} />
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-state">
                  <Scan className="empty-state-icon" />
                  <p>Upload an image and click "{mode === 'full_page' ? 'EXTRACT TEXT' : 'SPOT TEXT'}" to begin</p>
                </div>
              )}
            </div>
          </div>

          <div className="console">
            {consoleLog.map((log, index) => (
              <div key={index} className={`console-line ${log.type}`}>
                {log.text}
              </div>
            ))}
            <div className="console-line">
              <span className="console-cursor" />
            </div>
          </div>
        </main>
      </div>
    </>
  );
}

export default App;