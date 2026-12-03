package com.woncoin.issuer.project.repository;

import com.woncoin.issuer.project.entity.Project;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectRepository extends JpaRepository<Project, UUID> {}
