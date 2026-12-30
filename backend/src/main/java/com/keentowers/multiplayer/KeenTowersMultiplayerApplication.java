package com.keentowers.multiplayer;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;
import com.keentowers.multiplayer.config.MultiplayerProperties;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(MultiplayerProperties.class)
public class KeenTowersMultiplayerApplication {

    public static void main(String[] args) {
        SpringApplication.run(KeenTowersMultiplayerApplication.class, args);
    }
}
