import React, { useRef } from 'react';
import { Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { ArtworkItem } from '../types/autolayout';
import { MAX_CUSTOM_ARTWORKS } from '../utils/imageLibrary';

interface ImagePickerModalProps {
  open: boolean;
  artworks: ArtworkItem[];
  customArtworks: ArtworkItem[];
  activeArtworkId: string;
  imageLayerOn: boolean;
  imagePoolMode: 'all' | 'custom';
  onClose: () => void;
  onSelectArtwork: (art: ArtworkItem) => void;
  onUploadFiles: (files: File[]) => void;
  onDeleteArtwork: (id: string) => void;
  onChangePoolMode: (mode: 'all' | 'custom') => void;
  onToggleImageLayer: (enabled: boolean) => void;
}

export const ImagePickerModal: React.FC<ImagePickerModalProps> = ({
  open,
  artworks,
  customArtworks,
  activeArtworkId,
  imageLayerOn,
  imagePoolMode,
  onClose,
  onSelectArtwork,
  onUploadFiles,
  onDeleteArtwork,
  onChangePoolMode,
  onToggleImageLayer,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="image-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <ImageIcon size={15} />
            <span>Image Library · 图库与抽卡图源</span>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-actions-bar">
          <button
            type="button"
            className="modal-upload-btn"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={13} />
            <span>Upload Images / 上传图片（可多选）</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) onUploadFiles(files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className={`modal-toggle-btn ${imageLayerOn ? 'on' : ''}`}
            onClick={() => onToggleImageLayer(!imageLayerOn)}
          >
            {imageLayerOn ? 'Image Layer: ON' : 'Image Layer: OFF'}
          </button>
        </div>

        <div className="modal-section">
          <div className="modal-section-head">
            <span className="modal-section-title">
              My Images · 我的图库
              <span className="modal-count">
                {customArtworks.length}/{MAX_CUSTOM_ARTWORKS}
              </span>
            </span>
            <div className="modal-seg">
              <button
                type="button"
                className={`modal-seg-btn ${imagePoolMode === 'all' ? 'active' : ''}`}
                onClick={() => onChangePoolMode('all')}
                title="AutoLAYOUT 从内置图库 + 我的图库中随机选图"
              >
                全部图库
              </button>
              <button
                type="button"
                className={`modal-seg-btn ${imagePoolMode === 'custom' ? 'active' : ''}`}
                onClick={() => onChangePoolMode('custom')}
                disabled={customArtworks.length === 0}
                title="AutoLAYOUT 只从我的图库中随机选图"
              >
                仅我的图库
              </button>
            </div>
          </div>

          {customArtworks.length === 0 ? (
            <div className="pool-empty">
              上传你的照片后，按 Space 抽卡时会从图库中随机选用；图片保存在浏览器本地，刷新不丢。
            </div>
          ) : (
            <div className="artwork-grid">
              {customArtworks.map((art) => {
                const isActive = activeArtworkId === art.id && imageLayerOn;
                return (
                  <div
                    key={art.id}
                    role="button"
                    tabIndex={0}
                    className={`artwork-card ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      onSelectArtwork(art);
                      onClose();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectArtwork(art);
                        onClose();
                      }
                    }}
                  >
                    <div className="artwork-thumb">
                      <img src={art.dataUrl} alt={art.name} />
                      <button
                        type="button"
                        className="artwork-delete"
                        title="从我的图库删除"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteArtwork(art.id);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                    <div className="artwork-meta">
                      <span className="artwork-name">{art.name}</span>
                      <div className="artwork-dots">
                        {art.palette.slice(0, 4).map((hex, i) => (
                          <span key={i} style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-section">
          <div className="modal-section-head">
            <span className="modal-section-title">Built-in · 内置图库</span>
          </div>
          <div className="artwork-grid">
            {artworks.map((art) => {
              const isActive = activeArtworkId === art.id && imageLayerOn;
              return (
                <div
                  key={art.id}
                  role="button"
                  tabIndex={0}
                  className={`artwork-card ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onSelectArtwork(art);
                    onClose();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectArtwork(art);
                      onClose();
                    }
                  }}
                >
                  <div className="artwork-thumb">
                    <img src={art.dataUrl} alt={art.name} />
                  </div>
                  <div className="artwork-meta">
                    <span className="artwork-name">{art.name}</span>
                    <div className="artwork-dots">
                      {art.palette.slice(0, 4).map((hex, i) => (
                        <span key={i} style={{ backgroundColor: hex }} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
