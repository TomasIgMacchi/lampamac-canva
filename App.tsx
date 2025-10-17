/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { generateCompositeImage, removeObjectFromScene } from './services/geminiService';
import { fetchProductBySKU, imageUrlToFile } from './services/productService';
import { Product, ObjectRemovalState } from './types';
import Header from './components/Header';
import ImageUploader from './components/ImageUploader';
import ObjectCard from './components/ObjectCard';
import Spinner from './components/Spinner';
import DebugModal from './components/DebugModal';
import TouchGhost from './components/TouchGhost';

// Pre-load a transparent image to use for hiding the default drag ghost.
// This prevents a race condition on the first drag.
const transparentDragImage = new Image();
transparentDragImage.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// Helper to convert a data URL string to a File object
const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");

    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while(n--){
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, {type:mime});
}

const loadingMessages = [
    "Analizando tu producto...",
    "Examinando la escena...",
    "Describiendo la ubicación con IA...",
    "Creando el prompt perfecto...",
    "Generando opciones fotorrealistas...",
    "Ensamblando la escena final..."
];

const removalMessages = [
    "Analizando la escena...",
    "Identificando objetos a eliminar...",
    "Planificando el proceso de eliminación...",
    "Generando contenido de fondo...",
    "Integrando los cambios perfectamente...",
    "Finalizando la escena editada..."
];


const App: React.FC = () => {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
  const [sceneImage, setSceneImage] = useState<File | null>(null);
  const [originalSceneImage, setOriginalSceneImage] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [removalMessageIndex, setRemovalMessageIndex] = useState(0);
  const [persistedOrbPosition, setPersistedOrbPosition] = useState<{x: number, y: number} | null>(null);
  const [debugImageUrl, setDebugImageUrl] = useState<string | null>(null);
  const [debugPrompt, setDebugPrompt] = useState<string | null>(null);
  const [isDebugModalOpen, setIsDebugModalOpen] = useState(false);
  const [isLoadingProduct, setIsLoadingProduct] = useState<boolean>(false);
  
  // Object removal state
  const [removalState, setRemovalState] = useState<ObjectRemovalState>({
    isRemoving: false,
    removalPosition: null,
    removalDescription: null,
    removalDebugUrl: null
  });
  const [isRemovalMode, setIsRemovalMode] = useState<boolean>(false);

  // State for touch drag & drop
  const [isTouchDragging, setIsTouchDragging] = useState<boolean>(false);
  const [touchGhostPosition, setTouchGhostPosition] = useState<{x: number, y: number} | null>(null);
  const [isHoveringDropZone, setIsHoveringDropZone] = useState<boolean>(false);
  const [touchOrbPosition, setTouchOrbPosition] = useState<{x: number, y: number} | null>(null);
  const sceneImgRef = useRef<HTMLImageElement>(null);
  
  const sceneImageUrl = sceneImage ? URL.createObjectURL(sceneImage) : null;
  const productImageUrl = selectedProduct ? selectedProduct.imageUrl : null;

  const handleSceneImageUpload = useCallback((file: File) => {
    setSceneImage(file);
    setOriginalSceneImage(file); // Save the original image
    setPersistedOrbPosition(null);
    setDebugImageUrl(null);
    setDebugPrompt(null);
    setRemovalState({
      isRemoving: false,
      removalPosition: null,
      removalDescription: null,
      removalDebugUrl: null
    });
    setIsRemovalMode(false);
  }, []);


  const handleInstantStart = useCallback(async () => {
    setError(null);
    try {
      // Fetch the default images
      const [objectResponse, sceneResponse] = await Promise.all([
        fetch('/assets/object.jpeg'),
        fetch('/assets/scene.jpeg')
      ]);

      if (!objectResponse.ok || !sceneResponse.ok) {
        throw new Error('No se pudieron cargar las imágenes por defecto');
      }

      // Convert to blobs then to File objects
      const [objectBlob, sceneBlob] = await Promise.all([
        objectResponse.blob(),
        sceneResponse.blob()
      ]);

      const objectFile = new File([objectBlob], 'object.jpeg', { type: 'image/jpeg' });
      const sceneFile = new File([sceneBlob], 'scene.jpeg', { type: 'image/jpeg' });

      // Update state with the new files
      setSceneImage(sceneFile);
      setOriginalSceneImage(sceneFile);
      
      // Create product object for the default image
      const product: Product = {
        id: Date.now(),
        name: 'Lámpara de ejemplo',
        imageUrl: URL.createObjectURL(objectFile),
      };
      setProductImageFile(objectFile);
      setSelectedProduct(product);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`No se pudieron cargar las imágenes por defecto. Detalles: ${errorMessage}`);
      console.error(err);
    }
  }, []);

  const handleProductDrop = useCallback(async (position: {x: number, y: number}, relativePosition: { xPercent: number; yPercent: number; }) => {
    if (!productImageFile || !sceneImage || !selectedProduct) {
      setError('Ocurrió un error inesperado. Por favor intentá de nuevo.');
      return;
    }
    setPersistedOrbPosition(position);
    setIsLoading(true);
    setError(null);
    try {
      const { finalImageUrl, debugImageUrl, finalPrompt } = await generateCompositeImage(
        productImageFile, 
        selectedProduct.name,
        sceneImage,
        sceneImage.name,
        relativePosition
      );
      setDebugImageUrl(debugImageUrl);
      setDebugPrompt(finalPrompt);
      const newSceneFile = dataURLtoFile(finalImageUrl, `generated-scene-${Date.now()}.jpeg`);
      setSceneImage(newSceneFile);

    } catch (err)
 {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`No se pudo generar la imagen. ${errorMessage}`);
      console.error(err);
    } finally {
      setIsLoading(false);
      setPersistedOrbPosition(null);
    }
  }, [productImageFile, sceneImage, selectedProduct]);

  const handleObjectRemove = useCallback(async (position: {x: number, y: number}, relativePosition: { xPercent: number; yPercent: number; }) => {
    if (!sceneImage) {
      setError('No hay imagen de escena disponible para eliminar objetos.');
      return;
    }

    setRemovalState(prev => ({
      ...prev,
      isRemoving: true,
      removalPosition: position,
      removalDescription: null,
      removalDebugUrl: null
    }));
    setError(null);

    try {
      const { modifiedImageUrl, debugImageUrl } = await removeObjectFromScene(
        sceneImage,
        relativePosition,
        removalState.removalDescription || undefined
      );
      
      const newSceneFile = dataURLtoFile(modifiedImageUrl, `scene-with-removal-${Date.now()}.jpeg`);
      setSceneImage(newSceneFile);
      
      setRemovalState(prev => ({
        ...prev,
        isRemoving: false,
        removalDebugUrl: debugImageUrl
      }));

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`No se pudo eliminar el objeto de la escena. ${errorMessage}`);
      console.error(err);
      setRemovalState(prev => ({
        ...prev,
        isRemoving: false
      }));
    }
  }, [sceneImage, removalState.removalDescription]);


  const handleReset = useCallback(() => {
    // Let useEffect handle URL revocation
    setSelectedProduct(null);
    setProductImageFile(null);
    setSceneImage(null);
    setOriginalSceneImage(null);
    setError(null);
    setIsLoading(false);
    setPersistedOrbPosition(null);
    setDebugImageUrl(null);
    setDebugPrompt(null);
    setRemovalState({
      isRemoving: false,
      removalPosition: null,
      removalDescription: null,
      removalDebugUrl: null
    });
    setIsRemovalMode(false);
  }, []);

  const handleResetScene = useCallback(() => {
    // Reset only the scene to its original state, keep the product
    if (originalSceneImage) {
      setSceneImage(originalSceneImage);
      setPersistedOrbPosition(null);
      setDebugImageUrl(null);
      setDebugPrompt(null);
      setRemovalState({
        isRemoving: false,
        removalPosition: null,
        removalDescription: null,
        removalDebugUrl: null
      });
      setIsRemovalMode(false);
    }
  }, [originalSceneImage]);

  
  const handleChangeScene = useCallback(() => {
    setSceneImage(null);
    setOriginalSceneImage(null);
    setPersistedOrbPosition(null);
    setDebugImageUrl(null);
    setDebugPrompt(null);
    setRemovalState({
      isRemoving: false,
      removalPosition: null,
      removalDescription: null,
      removalDebugUrl: null
    });
    setIsRemovalMode(false);
  }, []);

  useEffect(() => {
    // Clean up the scene's object URL when the component unmounts or the URL changes
    return () => {
        if (sceneImageUrl) URL.revokeObjectURL(sceneImageUrl);
    };
  }, [sceneImageUrl]);
  
  useEffect(() => {
    // Clean up the product's object URL when the component unmounts or the URL changes
    return () => {
        if (productImageUrl && productImageUrl.startsWith('blob:')) {
            URL.revokeObjectURL(productImageUrl);
        }
    };
  }, [productImageUrl]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isLoading) {
        setLoadingMessageIndex(0); // Reset on start
        interval = setInterval(() => {
            setLoadingMessageIndex(prevIndex => (prevIndex + 1) % loadingMessages.length);
        }, 3000);
    }
    return () => {
        if (interval) clearInterval(interval);
    };
  }, [isLoading]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (removalState.isRemoving) {
        setRemovalMessageIndex(0); // Reset on start
        interval = setInterval(() => {
            setRemovalMessageIndex(prevIndex => (prevIndex + 1) % removalMessages.length);
        }, 3000);
    }
    return () => {
        if (interval) clearInterval(interval);
    };
  }, [removalState.isRemoving]);

  // Fetch product from query parameter
  useEffect(() => {
    const loadProductFromSKU = async () => {
      // Get SKU from query parameters
      const urlParams = new URLSearchParams(window.location.search);
      const sku = urlParams.get('sku');
      
      if (!sku) {
        setError('Por favor, proporcioná un SKU válido en la URL. Ejemplo: ?sku=FERROLUX-L-168N/T');
        return; // No SKU provided
      }

      setIsLoadingProduct(true);
      setError(null);

      try {
        // Find product data from local JSON
        const productData = await fetchProductBySKU(sku);
        
        // Fetch the image and convert it to a File object
        const imageFile = await imageUrlToFile(
          productData.imageUrl, 
          `${productData.sku}.jpg`
        );
        
        // Create product object
        const product: Product = {
          id: Date.now(),
          name: productData.name,
          imageUrl: URL.createObjectURL(imageFile),
        };
        
        setProductImageFile(imageFile);
        setSelectedProduct(product);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(`No se pudo cargar el producto: ${errorMessage}`);
        console.error('Error loading product from SKU:', err);
      } finally {
        setIsLoadingProduct(false);
      }
    };

    loadProductFromSKU();
  }, []); // Run once on mount

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!selectedProduct) return;
    // Prevent page scroll
    e.preventDefault();
    setIsTouchDragging(true);
    const touch = e.touches[0];
    setTouchGhostPosition({ x: touch.clientX, y: touch.clientY });
  };

  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (!isTouchDragging) return;
      const touch = e.touches[0];
      setTouchGhostPosition({ x: touch.clientX, y: touch.clientY });
      
      const elementUnderTouch = document.elementFromPoint(touch.clientX, touch.clientY);
      const dropZone = elementUnderTouch?.closest<HTMLDivElement>('[data-dropzone-id="scene-uploader"]');

      if (dropZone) {
          const rect = dropZone.getBoundingClientRect();
          setTouchOrbPosition({ x: touch.clientX - rect.left, y: touch.clientY - rect.top });
          setIsHoveringDropZone(true);
      } else {
          setIsHoveringDropZone(false);
          setTouchOrbPosition(null);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!isTouchDragging) return;
      
      const touch = e.changedTouches[0];
      const elementUnderTouch = document.elementFromPoint(touch.clientX, touch.clientY);
      const dropZone = elementUnderTouch?.closest<HTMLDivElement>('[data-dropzone-id="scene-uploader"]');

      if (dropZone && sceneImgRef.current) {
          const img = sceneImgRef.current;
          const containerRect = dropZone.getBoundingClientRect();
          const { naturalWidth, naturalHeight } = img;
          const { width: containerWidth, height: containerHeight } = containerRect;

          const imageAspectRatio = naturalWidth / naturalHeight;
          const containerAspectRatio = containerWidth / containerHeight;

          let renderedWidth, renderedHeight;
          if (imageAspectRatio > containerAspectRatio) {
              renderedWidth = containerWidth;
              renderedHeight = containerWidth / imageAspectRatio;
          } else {
              renderedHeight = containerHeight;
              renderedWidth = containerHeight * imageAspectRatio;
          }
          
          const offsetX = (containerWidth - renderedWidth) / 2;
          const offsetY = (containerHeight - renderedHeight) / 2;

          const dropX = touch.clientX - containerRect.left;
          const dropY = touch.clientY - containerRect.top;

          const imageX = dropX - offsetX;
          const imageY = dropY - offsetY;
          
          if (!(imageX < 0 || imageX > renderedWidth || imageY < 0 || imageY > renderedHeight)) {
            const xPercent = (imageX / renderedWidth) * 100;
            const yPercent = (imageY / renderedHeight) * 100;
            
            handleProductDrop({ x: dropX, y: dropY }, { xPercent, yPercent });
          }
      }

      setIsTouchDragging(false);
      setTouchGhostPosition(null);
      setIsHoveringDropZone(false);
      setTouchOrbPosition(null);
    };

    if (isTouchDragging) {
      document.body.style.overflow = 'hidden'; // Prevent scrolling
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleTouchEnd, { passive: false });
    }

    return () => {
      document.body.style.overflow = 'auto';
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isTouchDragging, handleProductDrop]);

  const renderContent = () => {
    if (error) {
       return (
           <div className="text-center animate-fade-in bg-red-50 border border-red-200 p-8 rounded-lg max-w-2xl mx-auto">
            <h2 className="text-3xl font-extrabold mb-4 text-red-800">Ocurrió un Error</h2>
            <p className="text-lg text-red-700 mb-6">{error}</p>
            {error.includes('SKU') ? (
              <div className="text-sm text-zinc-600">
                <p>Para usar Lampamac, necesitás proporcionar un SKU válido en la URL.</p>
                <p className="mt-2">Ejemplo: <code className="bg-zinc-100 px-2 py-1 rounded">http://localhost:3000/?sku=FERROLUX-L-168N/T</code></p>
              </div>
            ) : (
              <button
                  onClick={handleReset}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-8 rounded-lg text-lg transition-colors"
                >
                  Intentar de Nuevo
              </button>
            )}
          </div>
        );
    }

    if (isLoadingProduct) {
      return (
        <div className="text-center animate-fade-in">
          <Spinner />
          <p className="text-xl mt-4 text-zinc-600">Cargando producto...</p>
        </div>
      );
    }
    
    if (!productImageFile || !sceneImage) {
      return (
        <div className="w-full max-w-6xl mx-auto animate-fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            {/* Product Column - Show if product is loaded */}
            {productImageFile && selectedProduct ? (
              <div className="flex flex-col">
                <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Producto de Lampamac</h2>
                <div className="flex-grow flex items-center justify-center">
                  <div className="w-full max-w-xs">
                    <ObjectCard product={selectedProduct} isSelected={true} />
                  </div>
                </div>
                <div className="text-center mt-4">
                  <p className="text-sm text-zinc-500 font-medium">
                    Producto cargado desde https://lampamac.com.ar/
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col">
                <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Producto de Lampamac</h2>
                <div className="w-full aspect-video bg-zinc-100 border-2 border-dashed border-zinc-300 rounded-lg flex items-center justify-center">
                  <div className="text-center text-zinc-500 p-4">
                    <div className="text-4xl mb-2">🔍</div>
                    <p>Esperando SKU...</p>
                  </div>
                </div>
              </div>
            )}
            
            {/* Scene Column */}
            <div className="flex flex-col">
              <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Subí tu espacio o habitación</h2>
              <ImageUploader 
                id="scene-uploader"
                onFileSelect={handleSceneImageUpload}
                imageUrl={sceneImageUrl}
              />
            </div>
          </div>
          <div className="text-center mt-10 min-h-[4rem] flex flex-col justify-center items-center">
            <p className="text-zinc-500 animate-fade-in">
              Mostranos dónde querés ver tu lámpara: living, dormitorio, cocina o exterior.
            </p>
            <p className="text-zinc-500 animate-fade-in mt-2">
              Nuestra IA se encarga del resto. En segundos vas a ver una imagen realista de cómo quedaría tu lámpara de Lampamac en tu ambiente.
            </p>
            <p className="text-zinc-500 animate-fade-in mt-4">
              O hacé clic{' '}
              <button
                onClick={handleInstantStart}
                className="font-bold text-blue-600 hover:text-blue-800 underline transition-colors"
              >
                acá
              </button>
              {' '}para empezar al instante.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-7xl mx-auto animate-fade-in">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
          {/* Product Column */}
          <div className="md:col-span-1 flex flex-col">
            <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Producto</h2>
            <div className="flex-grow flex items-center justify-center">
              <div 
                  draggable="true" 
                  onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setDragImage(transparentDragImage, 0, 0);
                  }}
                  onTouchStart={handleTouchStart}
                  className="cursor-move w-full max-w-xs"
              >
                  <ObjectCard product={selectedProduct!} isSelected={true} />
              </div>
            </div>
            <div className="text-center mt-4">
               <div className="h-5 flex items-center justify-center">
                <p className="text-sm text-zinc-500 font-medium">
                    Producto de Lampamac
                </p>
               </div>
            </div>
          </div>
          {/* Scene Column */}
          <div className="md:col-span-2 flex flex-col">
            <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Escena</h2>
            <div className="flex-grow flex items-center justify-center">
              <ImageUploader 
                  ref={sceneImgRef}
                  id="scene-uploader" 
                  onFileSelect={handleSceneImageUpload} 
                  imageUrl={sceneImageUrl}
                  isDropZone={!!sceneImage && !isLoading && !removalState.isRemoving && !isRemovalMode}
                  onProductDrop={handleProductDrop}
                  persistedOrbPosition={persistedOrbPosition}
                  showDebugButton={!!debugImageUrl && !isLoading && !removalState.isRemoving}
                  onDebugClick={() => setIsDebugModalOpen(true)}
                  isTouchHovering={isHoveringDropZone}
                  touchOrbPosition={touchOrbPosition}
                  isRemovalMode={isRemovalMode}
                  onObjectRemove={handleObjectRemove}
                  removalPosition={removalState.removalPosition}
                  showRemovalDebugButton={!!removalState.removalDebugUrl && !removalState.isRemoving}
                  onRemovalDebugClick={() => setRemovalState(prev => ({ ...prev, removalDebugUrl: null }))}
              />
            </div>
            <div className="text-center mt-4">
              <div className="h-5 flex items-center justify-center gap-4">
                {sceneImage && !isLoading && !removalState.isRemoving && (
                  <>
                    <button
                        onClick={() => setIsRemovalMode(!isRemovalMode)}
                        className={`text-sm font-semibold transition-colors ${
                          isRemovalMode 
                            ? 'text-red-600 hover:text-red-800' 
                            : 'text-zinc-600 hover:text-zinc-800'
                        }`}
                    >
                        {isRemovalMode ? 'Salir del Modo Eliminación' : 'Eliminar Objetos'}
                    </button>
                    <button
                        onClick={handleChangeScene}
                        className="text-sm text-blue-600 hover:text-blue-800 font-semibold"
                    >
                        Cambiar Escena
                    </button>
                  </>
                )}
              </div>
            </div>
            
            {/* Reset Scene Button - Show when scene has been modified */}
            {sceneImage && (debugImageUrl || persistedOrbPosition) && !isLoading && !removalState.isRemoving && (
              <div className="text-center mt-6">
                <button
                  onClick={handleResetScene}
                  className="bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-bold py-3 px-8 rounded-lg text-lg transition-all transform hover:scale-105 shadow-lg flex items-center gap-2 mx-auto"
                >
                  🔄 Resetear Escena
                </button>
                <p className="text-xs text-zinc-500 mt-2">
                  Volver a la escena original sin el producto
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="text-center mt-10 min-h-[8rem] flex flex-col justify-center items-center">
           {isLoading ? (
             <div className="animate-fade-in">
                <Spinner />
                <p className="text-xl mt-4 text-zinc-600 transition-opacity duration-500">{loadingMessages[loadingMessageIndex]}</p>
             </div>
           ) : removalState.isRemoving ? (
             <div className="animate-fade-in">
                <Spinner />
                <p className="text-xl mt-4 text-red-600 transition-opacity duration-500">{removalMessages[removalMessageIndex]}</p>
             </div>
           ) : isRemovalMode ? (
             <p className="text-red-500 animate-fade-in">
                Hacé clic en cualquier objeto de la escena para eliminarlo.
             </p>
           ) : (
             <p className="text-zinc-500 animate-fade-in">
                Arrastrá el producto a una ubicación en la escena, o simplemente hacé clic donde lo querés.
             </p>
           )}
        </div>
      </div>
    );
  };
  
  return (
    <div className="min-h-screen bg-white text-zinc-800">
      <TouchGhost 
        imageUrl={isTouchDragging ? productImageUrl : null} 
        position={touchGhostPosition}
      />
      <div className="flex flex-col items-center gap-8 w-full p-4 md:p-8">
        <Header />
        <main className="w-full">
          {renderContent()}
        </main>
        
        {/* Value Proposition Section */}
        <section className="w-full max-w-6xl mx-auto mt-16 mb-16">
          <div className="text-center mb-12">
            <h2 className="text-4xl md:text-5xl font-bold text-zinc-800 mb-6">
              Tomá decisiones inteligentes al decorar
            </h2>
            <p className="text-xl text-zinc-600 max-w-4xl mx-auto leading-relaxed">
              Ver una lámpara de Lampamac en tu espacio cambia todo.
              <br />
              Con Lampamac podés probar diferentes modelos de nuestro catálogo sin instalar nada. Ideal para comparar opciones antes de comprar.
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="text-center p-6 bg-zinc-50 rounded-lg">
              <div className="text-3xl mb-3">✅</div>
              <h3 className="font-semibold text-zinc-800 mb-2">Visualización realista e instantánea</h3>
            </div>
            <div className="text-center p-6 bg-zinc-50 rounded-lg">
              <div className="text-3xl mb-3">✅</div>
              <h3 className="font-semibold text-zinc-800 mb-2">Compatible con todos los productos de Lampamac</h3>
            </div>
            <div className="text-center p-6 bg-zinc-50 rounded-lg">
              <div className="text-3xl mb-3">✅</div>
              <h3 className="font-semibold text-zinc-800 mb-2">Ahorra tiempo y evita devoluciones</h3>
            </div>
            <div className="text-center p-6 bg-zinc-50 rounded-lg">
              <div className="text-3xl mb-3">✅</div>
              <h3 className="font-semibold text-zinc-800 mb-2">Ideal para diseñadores, arquitectos y amantes del diseño</h3>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="w-full max-w-4xl mx-auto text-center mb-16">
          <div className="bg-gradient-to-r from-blue-50 to-green-50 rounded-2xl p-12">
            <h2 className="text-4xl md:text-5xl font-bold text-zinc-800 mb-6">
              Probá ahora y enamorate de tu próxima lámpara ✨
            </h2>
            <p className="text-xl text-zinc-600 mb-8 leading-relaxed">
              Subí la foto de tu espacio y descubrí cómo la iluminación de Lampamac transforma tu ambiente.
              <br />
              ¡Experimentá con diferentes modelos de nuestro catálogo hasta encontrar el perfecto!
            </p>
            <button className="bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-bold py-4 px-12 rounded-lg text-xl transition-all transform hover:scale-105 shadow-lg">
              🔥 Empezar ahora
            </button>
          </div>
        </section>

        {/* Footer */}
        <footer className="w-full max-w-4xl mx-auto text-center py-8 border-t border-zinc-200">
          <p className="text-zinc-500 text-sm">
            Desarrollado por Lampamac — Innovando la forma en que elegís iluminación.
            <br />
            Hecho en Argentina 🇦🇷 con pasión por el diseño y la tecnología.
          </p>
        </footer>
      </div>
      
      <DebugModal 
        isOpen={isDebugModalOpen} 
        onClose={() => setIsDebugModalOpen(false)}
        imageUrl={debugImageUrl}
        prompt={debugPrompt}
      />
      <DebugModal 
        isOpen={!!removalState.removalDebugUrl && !removalState.isRemoving} 
        onClose={() => setRemovalState(prev => ({ ...prev, removalDebugUrl: null }))}
        imageUrl={removalState.removalDebugUrl}
        prompt="Vista de depuración de eliminación de objetos - mostrando dónde se realizó la eliminación"
      />
    </div>
  );
};

export default App;
