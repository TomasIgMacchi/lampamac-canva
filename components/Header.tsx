/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';

const Header: React.FC = () => {
  return (
    <header className="w-full p-4 text-center">
      <div className="flex items-center justify-center">
          <h1 className="text-6xl md:text-8xl font-extrabold tracking-tight text-zinc-800">
            Lampamac
          </h1>
      </div>
      <h2 className="mt-6 text-3xl md:text-4xl font-bold text-zinc-800">
        Visualizá tu lámpara antes de comprarla
      </h2>
      <p className="mt-4 text-lg text-zinc-600 max-w-3xl mx-auto">
        Descubrí cómo se verá en tu casa.
        <br />
        Con Lampamac, podés subir una foto de tu habitación y ver tu lámpara de Lampamac integrada de forma realista —como si ya estuviera instalada.
      </p>
      <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center items-center">
        <button className="bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors flex items-center gap-2">
          🏡 Subir escena
        </button>
      </div>
      <div className="mt-8 max-w-4xl mx-auto">
        <p className="text-zinc-500 text-sm leading-relaxed">
          Simplemente subí la foto de tu espacio y seleccioná tu lámpara de Lampamac.
          <br />
          Lampamac combina ambas imágenes con tecnología de IA para crear una vista fotorealista y natural, ayudándote a tomar decisiones seguras y sin dudas.
        </p>
      </div>
    </header>
  );
};

export default Header;
