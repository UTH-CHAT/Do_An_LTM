package vn.edu.uth.chat.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

/** Cấp access token (JWT). Token chỉ chứa id người dùng và thời hạn; vai trò luôn đọc từ DB. */
@Service
class AccessTokenService {

	/** Contract cho tối đa 900 giây. */
	static final Duration LIFETIME = Duration.ofSeconds(900);

	private final JwtEncoder encoder;

	AccessTokenService(JwtEncoder encoder) {
		this.encoder = encoder;
	}

	String issue(Long userId, Instant now) {
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.id(UUID.randomUUID().toString())
			.subject(userId.toString())
			.issuedAt(now)
			.expiresAt(now.plus(LIFETIME))
			.build();
		JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
		return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
	}
}
