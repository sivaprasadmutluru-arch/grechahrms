package com.example.demo.common.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

@Service
@Slf4j
public class FileUploadService {

    @Value("${file.upload-dir:./media}")
    private String uploadDir;

    /**
     * Store a file under a sub-directory and return the relative URL path.
     *
     * @param file      the multipart file to store
     * @param subDir    sub-directory within the upload root (e.g. "profile-photos", "documents")
     * @return relative path like "profile-photos/abc123_filename.png"
     */
    public String store(MultipartFile file, String subDir) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("File must not be empty");
        }

        String originalFilename = StringUtils.cleanPath(
                file.getOriginalFilename() != null ? file.getOriginalFilename() : "upload"
        );

        // Prevent path traversal attacks
        if (originalFilename.contains("..")) {
            throw new IllegalArgumentException("Filename contains invalid path sequence: " + originalFilename);
        }

        String uniqueName = UUID.randomUUID() + "_" + originalFilename;
        Path targetDir = resolve(subDir);
        Path targetFile = targetDir.resolve(uniqueName);

        try {
            Files.createDirectories(targetDir);
            Files.copy(file.getInputStream(), targetFile, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new RuntimeException("Failed to store file " + originalFilename, e);
        }

        return subDir + "/" + uniqueName;
    }

    /**
     * Store raw bytes (e.g. a generated report, not a user upload) under a sub-directory
     * and return the relative path.
     */
    public String storeBytes(byte[] bytes, String filename, String subDir) {
        String safeName = StringUtils.cleanPath(filename != null ? filename : "file");
        if (safeName.contains("..")) {
            throw new IllegalArgumentException("Filename contains invalid path sequence: " + safeName);
        }
        String uniqueName = UUID.randomUUID() + "_" + safeName;
        Path targetDir = resolve(subDir);
        Path targetFile = targetDir.resolve(uniqueName);
        try {
            Files.createDirectories(targetDir);
            Files.write(targetFile, bytes);
        } catch (IOException e) {
            throw new RuntimeException("Failed to store file " + safeName, e);
        }
        return subDir + "/" + uniqueName;
    }

    /**
     * Read back a previously stored file's bytes by its relative path.
     */
    public byte[] readBytes(String relativePath) {
        try {
            return Files.readAllBytes(resolve(relativePath));
        } catch (IOException e) {
            throw new RuntimeException("Failed to read file " + relativePath, e);
        }
    }

    /**
     * Delete a previously stored file by its relative path.
     */
    public void delete(String relativePath) {
        if (relativePath == null || relativePath.isBlank()) return;
        Path target = resolve(relativePath);
        try {
            Files.deleteIfExists(target);
        } catch (IOException e) {
            log.warn("Failed to delete file {}: {}", relativePath, e.getMessage());
        }
    }

    /**
     * Store a file scoped to an organization's folder.
     * Files are stored under: {uploadDir}/{orgSlug}/{subDir}/
     *
     * @param file    the multipart file to store
     * @param orgSlug the organization slug (e.g. "abc-corp"), used as the top-level folder
     * @param subDir  sub-directory within the org folder (e.g. "logos", "employees")
     * @return relative path like "abc-corp/logos/uuid_file.png"
     */
    public String storeOrgScoped(MultipartFile file, String orgSlug, String subDir) {
        String safeSlug = orgSlug.toLowerCase().replaceAll("[^a-z0-9_-]", "-");
        return store(file, safeSlug + "/" + subDir);
    }

    /** Same org-scoped folder convention as {@link #storeOrgScoped}, for raw bytes. */
    public String storeBytesOrgScoped(byte[] bytes, String filename, String orgSlug, String subDir) {
        String safeSlug = orgSlug.toLowerCase().replaceAll("[^a-z0-9_-]", "-");
        return storeBytes(bytes, filename, safeSlug + "/" + subDir);
    }

    /**
     * Resolve a relative path to a fully qualified file system path (for serving).
     */
    public Path resolve(String relativePath) {
        Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
        if (relativePath == null) throw new IllegalArgumentException("Invalid file path");
        if (!relativePath.isEmpty()) StoredFileAccess.canonicalPath(relativePath);
        Path target = root.resolve(relativePath).normalize();
        if (!target.startsWith(root)) throw new org.springframework.security.access.AccessDeniedException("Invalid file path");
        // Check existing ancestors too: a symlink directory must not escape storage.
        try {
            if (Files.exists(root)) {
                Path ancestor = target;
                while (!Files.exists(ancestor) && ancestor.startsWith(root) && !ancestor.equals(root)) ancestor = ancestor.getParent();
                for (Path part = ancestor; !part.equals(root) && part.startsWith(root); part = part.getParent()) {
                    if (Files.isSymbolicLink(part))
                        throw new org.springframework.security.access.AccessDeniedException("Invalid file path");
                }
                if (!ancestor.toRealPath().startsWith(root.toRealPath()))
                    throw new org.springframework.security.access.AccessDeniedException("Invalid file path");
            }
        } catch (IOException e) {
            throw new org.springframework.security.access.AccessDeniedException("Invalid file path");
        }
        return target;
    }
}
