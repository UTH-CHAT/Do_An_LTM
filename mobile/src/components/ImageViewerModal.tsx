import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Image,
  TouchableOpacity,
  Text,
  StyleSheet,
  Dimensions,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';

interface ImageViewerModalProps {
  visible: boolean;
  imageUri: string | null;
  onClose: () => void;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export const ImageViewerModal: React.FC<ImageViewerModalProps> = ({
  visible,
  imageUri,
  onClose,
}) => {
  const [isZoomed, setIsZoomed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // Reset trạng thái mỗi khi mở ảnh mới
  useEffect(() => {
    if (visible && imageUri) {
      setIsZoomed(false);
      setIsLoading(true);
      setHasError(false);
    }
  }, [visible, imageUri]);

  if (!imageUri) return null;

  const handleClose = () => {
    setIsZoomed(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <StatusBar barStyle="light-content" />
      <View style={styles.overlay}>
        {/* Nút đóng (X) */}
        <TouchableOpacity
          style={styles.closeButton}
          onPress={handleClose}
          activeOpacity={0.8}
        >
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>

        {/* Trạng thái 1: Ảnh bị lỗi */}
        {hasError ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorIcon}>⚠️</Text>
            <Text style={styles.errorTitle}>Không thể tải ảnh</Text>
            <Text style={styles.errorSubtitle}>
              Ảnh bị lỗi, đã bị xóa hoặc kết nối mạng không ổn định.
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={handleClose}>
              <Text style={styles.retryText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* Trạng thái 2: Hiển thị ảnh (tự giữ đúng tỷ lệ ngang/dọc) */
          <ScrollView
            contentContainerStyle={styles.scrollContainer}
            maximumZoomScale={3}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            centerContent
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => !isLoading && setIsZoomed((prev) => !prev)}
            >
              <Image
                source={{ uri: imageUri }}
                style={[styles.image, isZoomed && styles.imageZoomed]}
                resizeMode="contain"
                onLoadStart={() => {
                  setIsLoading(true);
                  setHasError(false);
                }}
                onLoadEnd={() => setIsLoading(false)}
                onError={() => {
                  setIsLoading(false);
                  setHasError(true);
                }}
              />
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* Vòng xoay đang tải */}
        {isLoading && !hasError && (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator size="large" color="#FFFFFF" />
          </View>
        )}

        {/* Dòng gợi ý */}
        {!hasError && (
          <Text style={styles.hintText}>
            {isZoomed
              ? 'Chạm vào ảnh để thu nhỏ'
              : 'Chạm vào ảnh hoặc chụm 2 ngón để phóng to'}
          </Text>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 52,
    right: 20,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.8,
  },
  imageZoomed: {
    width: SCREEN_WIDTH * 1.8,
    height: SCREEN_HEIGHT * 1.44,
  },
  loadingOverlay: {
   position: 'absolute',
top: 0,
left: 0,
right: 0,
bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    paddingHorizontal: 32,
    alignItems: 'center',
  },
  errorIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  errorTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  errorSubtitle: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  hintText: {
    position: 'absolute',
    bottom: 36,
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 13,
  },
});