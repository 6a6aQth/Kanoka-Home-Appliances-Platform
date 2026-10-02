"use client";
import { cn } from "@/lib/utils";
import React, { useId, useRef, useState } from "react";
import { motion } from "motion/react";
import { IconUpload } from "@tabler/icons-react";
import { useDropzone } from "react-dropzone";

const mainVariant = {
  initial: {
    x: 0,
    y: 0,
  },
  animate: {
    x: 20,
    y: -20,
    opacity: 0.9,
  },
};

const secondaryVariant = {
  initial: {
    opacity: 0,
  },
  animate: {
    opacity: 1,
  },
};

const RASTER_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

function isUploadImage(file: File, allowSvg: boolean) {
  if (file.type === "image/svg+xml") return allowSvg;
  if (file.type.startsWith("image/") && file.type !== "image/svg+xml") return true;
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name) || (allowSvg && /\.svg$/i.test(file.name));
}

export const FileUpload = ({
  onChange,
  maxFiles = 1,
  allowSvg = false,
}: {
  onChange?: (files: File[]) => void;
  /** Brand logos use 1. Product galleries use 5. */
  maxFiles?: number;
  /** Brand logos may be SVG. Product photos stay raster. */
  allowSvg?: boolean;
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const handleFileChange = (incoming: File[]) => {
    const images = incoming.filter((file) => isUploadImage(file, allowSvg));
    setFiles((prevFiles) => {
      const room = Math.max(0, maxFiles - prevFiles.length);
      const next = [...prevFiles, ...images.slice(0, room)];
      onChange?.(next);
      return next;
    });
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const { getRootProps, isDragActive } = useDropzone({
    multiple: maxFiles > 1,
    noClick: true,
    maxFiles,
    accept: allowSvg
      ? { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"] }
      : { "image/jpeg": [], "image/png": [], "image/webp": [], "image/gif": [] },
    onDrop: handleFileChange,
    onDropRejected: (error) => {
      console.log(error);
    },
  });

  return (
    <div className="w-full" {...getRootProps()}>
      <motion.div
        onClick={handleClick}
        whileHover="animate"
        className="group/file relative block w-full cursor-pointer overflow-hidden rounded-lg px-4 py-5"
      >
        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept={allowSvg ? `${RASTER_ACCEPT},image/svg+xml` : RASTER_ACCEPT}
          multiple={maxFiles > 1}
          onChange={(e) => handleFileChange(Array.from(e.target.files || []))}
          className="hidden"
        />
        <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,white,transparent)]">
          <GridPattern />
        </div>
        <div className="flex flex-col items-center justify-center">
          <p className="relative z-20 font-sans text-sm font-medium text-neutral-700">
            Upload file
          </p>
          <p className="relative z-20 mt-1 font-sans text-xs text-neutral-400">
            Drag or drop your files here or click to upload
          </p>
          <div className="relative mx-auto mt-4 w-full max-w-xs">
            {files.length > 0 &&
              files.map((file, idx) => (
                <motion.div
                  key={"file" + idx}
                  layoutId={idx === 0 ? "file-upload" : "file-upload-" + idx}
                  className={cn(
                    "relative z-40 mx-auto mt-3 flex w-full flex-col items-start justify-start overflow-hidden rounded-md bg-white p-3",
                    "shadow-sm",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-4">
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                      className="max-w-xs truncate text-sm text-neutral-700"
                    >
                      {file.name}
                    </motion.p>
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                      className="w-fit shrink-0 rounded-lg px-2 py-1 text-xs text-neutral-600"
                    >
                      {(file.size / (1024 * 1024)).toFixed(2)} MB
                    </motion.p>
                  </div>

                  <div className="mt-2 flex w-full flex-col items-start justify-between text-xs text-neutral-600 sm:flex-row sm:items-center">
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                      className="rounded-md bg-gray-100 px-1 py-0.5"
                    >
                      {file.type}
                    </motion.p>

                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      layout
                    >
                      modified{""}
                      {new Date(file.lastModified).toLocaleDateString()}
                    </motion.p>
                  </div>
                </motion.div>
              ))}
            {!files.length && (
              <motion.div
                layoutId="file-upload"
                variants={mainVariant}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 20,
                }}
                className={cn(
                  "relative z-40 mx-auto mt-3 flex h-14 w-14 items-center justify-center rounded-md bg-white group-hover/file:shadow-lg",
                  "shadow-[0px_10px_50px_rgba(0,0,0,0.1)]",
                )}
              >
                {isDragActive ? (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center text-neutral-600"
                  >
                    Drop it
                    <IconUpload className="h-4 w-4 text-neutral-600" />
                  </motion.p>
                ) : (
                  <IconUpload className="h-4 w-4 text-neutral-600" />
                )}
              </motion.div>
            )}

            {!files.length && (
              <motion.div
                variants={secondaryVariant}
                className="absolute inset-0 z-30 mx-auto mt-3 flex h-14 w-14 items-center justify-center rounded-md border border-dashed border-sky-400 bg-transparent opacity-0"
              ></motion.div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export function GridPattern() {
  const columns = 18;
  const rows = 5;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-px bg-stone-150">
      {Array.from({ length: rows }).map((_, row) =>
        Array.from({ length: columns }).map((_, col) => {
          const index = row * columns + col;
          return (
            <div
              key={`${col}-${row}`}
              className={`h-6 w-6 shrink-0 rounded-[2px] ${
                index % 2 === 0 ? "bg-ivory" : "bg-white"
              }`}
            />
          );
        }),
      )}
    </div>
  );
}
