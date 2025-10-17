/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export interface ProductData {
  id: string;
  sku: string;
  name: string;
  imageUrl: string;
  description?: string;
}

export interface LampamacProduct {
  name: string;
  sku: string;
  supplierImg: string;
}

// Import the lampamac products data
import lampamacProducts from '../lampamac.json';

/**
 * Finds product data from the local lampamac.json file using the SKU
 * @param sku - The product SKU to find
 * @returns Promise with the product data
 */
export async function fetchProductBySKU(sku: string): Promise<ProductData> {
  try {
    // Search for the product in the local JSON data
    const product = (lampamacProducts as LampamacProduct[]).find(p => p.sku === sku);
    
    if (!product) {
      throw new Error(`Producto con SKU "${sku}" no encontrado`);
    }
    
    // Convert to ProductData format
    const productData: ProductData = {
      id: product.sku, // Use SKU as ID
      sku: product.sku,
      name: product.name,
      imageUrl: product.supplierImg
    };
    
    return productData;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Ocurrió un error inesperado al obtener los datos del producto');
  }
}

/**
 * Converts an image URL to a File object by fetching it directly
 * @param imageUrl - The URL of the image
 * @param filename - The filename to use for the File object
 * @returns Promise with the File object
 */
export async function imageUrlToFile(imageUrl: string, filename: string): Promise<File> {
  try {
    // Fetch the image directly from the URL
    const response = await fetch(imageUrl);
    
    if (!response.ok) {
      throw new Error(`No se pudo obtener la imagen: ${response.statusText}`);
    }
    
    const blob = await response.blob();
    return new File([blob], filename, { type: blob.type });
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Ocurrió un error inesperado al obtener la imagen');
  }
}


